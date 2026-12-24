// Vetro's Now Playing reader and remote. Since macOS 15.4 only Apple-signed processes may read what's
// playing, so Vetro runs this inside /usr/bin/perl (an Apple platform binary), which loads it
// with DynaLoader and calls vetro_np_loop. Each "get" line on stdin answers one JSON line:
// {"elapsed": seconds now, "duration": seconds, "rate": 0|1}; {"rate": 0|1} for something with no
// length (a live stream); {} when no app is in Now Playing; {"unknown": true} when it didn't answer.
// "meta" answers {"title", "artist", "app", "color"} for what's playing, colour from its artwork.
// "set <seconds>" moves the playhead and "cmd <n>" sends a MediaRemote command (2 play/pause,
// 4 next, 5 previous); neither answers. Commands go out from here too, not from Vetro: what's
// playing honours them from an Apple process. It exits when Vetro closes stdin (Vetro quit).
#import <AppKit/AppKit.h>
#import <Foundation/Foundation.h>
#include <dlfcn.h>
#include <stdlib.h>
#include <string.h>

typedef void (*GetInfo)(dispatch_queue_t, void (^)(CFDictionaryRef));
typedef void (*SetElapsed)(double);
typedef bool (*SendCommand)(unsigned, CFDictionaryRef);
typedef void (*GetPID)(dispatch_queue_t, void (^)(int));

// The artwork's colour as light: colourful pixels count for more, then it is lifted bright.
static NSString *tint(NSData *art) {
  NSImage *img = [[NSImage alloc] initWithData:art];
  CGImageRef cg = [img CGImageForProposedRect:NULL context:nil hints:nil];
  if (!cg) return nil;
  uint8_t px[16 * 16 * 4];
  CGColorSpaceRef space = CGColorSpaceCreateDeviceRGB();
  CGContextRef c = CGBitmapContextCreate(px, 16, 16, 8, 64, space, (CGBitmapInfo)kCGImageAlphaPremultipliedLast);
  CGColorSpaceRelease(space);
  if (!c) return nil;
  CGContextDrawImage(c, CGRectMake(0, 0, 16, 16), cg);
  CGContextRelease(c);
  double r = 0, g = 0, b = 0, w = 0;
  for (int i = 0; i < 256; i++) {
    double R = px[4 * i], G = px[4 * i + 1], B = px[4 * i + 2];
    double k = MAX(R, MAX(G, B)) - MIN(R, MIN(G, B)) + 4;
    r += R * k, g += G * k, b += B * k, w += k;
  }
  r /= w, g /= w, b /= w;
  double top = MAX(r, MAX(g, b));
  if (top > 1) r *= 235 / top, g *= 235 / top, b *= 235 / top;
  return [NSString stringWithFormat:@"%.0f,%.0f,%.0f", r, g, b];
}

static NSString *meta(GetInfo info, GetPID pid) {
  dispatch_group_t group = dispatch_group_create();
  dispatch_queue_t q = dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0);
  __block NSDictionary *found = nil;
  __block int who = 0;
  dispatch_group_enter(group);
  info(q, ^(CFDictionaryRef d) {
    found = [(__bridge NSDictionary *)d copy];
    dispatch_group_leave(group);
  });
  if (pid) {
    dispatch_group_enter(group);
    pid(q, ^(int p) {
      who = p;
      dispatch_group_leave(group);
    });
  }
  if (dispatch_group_wait(group, dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC)) != 0) return @"{}";
  NSMutableDictionary *out = [NSMutableDictionary dictionary];
  NSString *title = found[@"kMRMediaRemoteNowPlayingInfoTitle"];
  NSString *artist = found[@"kMRMediaRemoteNowPlayingInfoArtist"];
  NSData *art = found[@"kMRMediaRemoteNowPlayingInfoArtworkData"];
  if ([title isKindOfClass:NSString.class]) out[@"title"] = title;
  if ([artist isKindOfClass:NSString.class]) out[@"artist"] = artist;
  if (who > 0) {
    NSString *name = [NSRunningApplication runningApplicationWithProcessIdentifier:who].localizedName;
    if (name) out[@"app"] = name;
  }
  if ([art isKindOfClass:NSData.class]) {
    NSString *color = tint(art);
    if (color) out[@"color"] = color;
  }
  NSData *j = [NSJSONSerialization dataWithJSONObject:out options:0 error:nil];
  return [[NSString alloc] initWithData:j encoding:NSUTF8StringEncoding];
}

static NSString *answer(GetInfo info) {
  dispatch_semaphore_t done = dispatch_semaphore_create(0);
  // No reply in time: say so, rather than claim nothing is playing.
  __block NSDictionary *out = @{@"unknown" : @YES};
  info(dispatch_get_global_queue(QOS_CLASS_USER_INTERACTIVE, 0), ^(CFDictionaryRef d) {
    NSDictionary *n = (__bridge NSDictionary *)d;
    NSNumber *elapsed = n[@"kMRMediaRemoteNowPlayingInfoElapsedTime"];
    NSNumber *duration = n[@"kMRMediaRemoteNowPlayingInfoDuration"];
    NSNumber *rate = n[@"kMRMediaRemoteNowPlayingInfoPlaybackRate"];
    NSDate *stamp = n[@"kMRMediaRemoteNowPlayingInfoTimestamp"];
    if (n.count == 0) {
      out = @{};  // nothing in Now Playing at all
    } else if (duration.doubleValue <= 0) {
      out = @{@"rate" : rate ?: @0};  // something with no length (a live stream)
    } else {
      double e = elapsed.doubleValue;
      // The elapsed time is as of the timestamp: move it on to now while playing.
      if (rate.doubleValue > 0 && [stamp isKindOfClass:NSDate.class]) e += rate.doubleValue * -stamp.timeIntervalSinceNow;
      out = @{@"elapsed" : @(e), @"duration" : duration, @"rate" : rate ?: @0};
    }
    dispatch_semaphore_signal(done);
  });
  dispatch_semaphore_wait(done, dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1.5 * NSEC_PER_SEC)));
  NSData *j = [NSJSONSerialization dataWithJSONObject:out options:0 error:nil];
  return [[NSString alloc] initWithData:j encoding:NSUTF8StringEncoding];
}

void vetro_np_loop(void) {
  void *h = dlopen("/System/Library/PrivateFrameworks/MediaRemote.framework/MediaRemote", RTLD_NOW);
  GetInfo info = h ? (GetInfo)dlsym(h, "MRMediaRemoteGetNowPlayingInfo") : NULL;
  SetElapsed set = h ? (SetElapsed)dlsym(h, "MRMediaRemoteSetElapsedTime") : NULL;
  SendCommand send = h ? (SendCommand)dlsym(h, "MRMediaRemoteSendCommand") : NULL;
  GetPID pid = h ? (GetPID)dlsym(h, "MRMediaRemoteGetNowPlayingApplicationPID") : NULL;
  char line[64];
  while (fgets(line, sizeof line, stdin)) {
    @autoreleasepool {
      if (strncmp(line, "set ", 4) == 0) {
        if (set) set(atof(line + 4));
        continue;
      }
      if (strncmp(line, "cmd ", 4) == 0) {
        if (send) send((unsigned)atoi(line + 4), NULL);
        continue;
      }
      NSString *a = @"{}";
      if (info && strncmp(line, "get", 3) == 0) a = answer(info);
      if (info && strncmp(line, "meta", 4) == 0) a = meta(info, pid);
      fprintf(stdout, "%s\n", a.UTF8String);
      fflush(stdout);
    }
  }
}
