# Release checklist

Every release is tried on a real Mac, not only compiled.

| Area | What must hold |
|---|---|
| Idle | With the panel closed, Vetro sits near 0 % CPU in Activity Monitor. Open, it stays low. |
| Glow | Moves smoothly without jumps, on the desktop, over a full-screen app, and on a second display. |
| HUD | Nothing keeps animating after it fades. |
| Settings | Changing several sliders and switches quickly never snaps one back. |
| Glass | Reflections and colours agree across panel, HUD and glow. |
| Now playing | Title and app appear while seeking in Safari and Chrome; with nothing playing, nothing shows. |
| Update | Accessibility stays granted after updating, and the installer can roll back. |
