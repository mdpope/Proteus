# Set up and verify a Remote Desktop host

Use the host’s enrolled Proteus installation and the intended Life account. A computer can be online in **Computer Connections**, and its Life account can see shared computers, before the computer itself is ready to host a Remote Desktop session.

1. On the computer you want to control, open **Engine Room → Remote Desktop**. Enroll **This computer** if needed. Choose **Ask each time** for attended sessions or **Managed computer** only when its owner has authorized managed access. Save sharing.
2. Use **Share with my other devices** for viewers using that same Life account. To share with another Life account, enter its verified address and choose **Request a session** or the approved **Manage remotely** access. The recipient accepts the invitation on their own Remote Desktop screen. Refresh the viewer list and confirm the host appears under the correct account.
3. Start the **Remote Desktop service** from the host panel. This launches the enrolled, app-managed MeshAgent companion. On Windows, the release runs it in the signed-in user’s session. A Windows Services entry or a separately downloaded MeshAgent is unnecessary for this workflow.
4. Finish any required OS permission on the host using the steps below. Start from the host panel again if installation stalled. After a newly authorized macOS capture permission, use **Restart** in that panel once, when active sessions can safely end.
5. Connect to the exact host from a desktop client and then from iPhone or iPad. Check that the viewer shows a visible window as well as wallpaper, that it updates, that the remote pointer and a harmless keystroke work, and that the local keyboard remains usable. For an attended host, verify its session prompt. End each test and verify that the session closes. Record the host OS and build, display/session type, viewer build, and actual result for picture, input, local input, and disconnection.

## Steps the host user may need to perform

- **macOS.** Open **System Settings → Privacy & Security → Screen & System Audio Recording**. Use **Show MeshAgent and open settings** in Proteus when available. Choose the exact executable revealed by the running installation, normally `~/Library/Application Support/Proteus/remote-desktop/agent/meshagent`, and enable it. Confirm Accessibility separately if clicks or keys fail. The Screen Recording entry for `Proteus.app` can be enabled while the distinct capture helper is still denied. A wallpaper-only or gray frame on multiple viewers points to the source Mac’s capture path. Ask the host user to make OS privacy changes and authorize any macOS prompt.
- **KDE Wayland.** On Linux Laptop (`laptop7`), the Dec 2 companion connected to a viewer and showed a desktop-sharing notice on the host. The viewer then reported “This platform is configured to use Xwayland” and asked for Xorg. Capture and input failed before KDE offered any portal permission. An XWayland Proteus window still belongs to a Wayland desktop session. Changing the app’s window-placement flags does not switch the desktop session. For an X11 baseline, the host user can save their work, sign out locally, and choose **Plasma (X11)** on the login screen if available. For native Wayland acceptance, use a companion with confirmed KDE portal support, then have the host user choose the display or window and approve capture and input when prompted. Record picture and input independently.
- **Windows.** Keep the user’s desktop session signed in. Check the Proteus service row and the exact provisioning error. If a Windows security dialog needs a decision, have the user review it locally. **The selected architecture is invalid** identifies Life website validation. A download **404** after that validation passes can mean the pinned MeshCentral image lacks the requested agent build. The Dec 2 image serves the Windows x64 and arm64 executables as MeshCentral IDs `4` and `43`. Proteus runs them in the signed-in session with the `connect` command. Retest through the host’s **Start** control and confirm the host comes online before opening a viewer.

## Product issues to track

The native iPhone and iPad tab requests MeshCentral's full viewer so Proteus can mount its
compact themed controls. A mounted toolbar confirms the viewer loaded. Confirm that the canvas
shows the host's picture and responds to input before recording a successful session.

On iPhone and iPad, click the remote text field, then tap the keyboard icon. Text and editing
keys go to the remote computer as you type. Tap the icon again to dismiss the keyboard.
Turn on **Trackpad mode** under **Remote Desktop options** to move the pointer with one finger
and tap to click at the pointer. Desktop viewers with a touchscreen also offer Trackpad mode.
Hold for half a second, then move your finger to drag from the
pointer. Lift to drop, or lift without moving after the hold to right-click. When zoomed in, the
picture follows the pointer and keeps it centered until the picture reaches an edge.

On the touchscreen, slide two fingers together to scroll the remote app up or down at any
zoom level. Pinch with two fingers to zoom. Drag with three fingers to pan the picture in any
direction. Horizontal scrolling inside remote apps requires support in the viewer and the host
agent because the current connection carries one scroll axis.

**Remote Desktop options** lists monitors on mobile when the host reports multiple displays.
The current macOS MeshAgent capture path uses the Mac's primary display. Switching between
physical displays on a Mac requires support in its capture agent.

- Keep service errors next to the Start and Restart controls and name the failed stage, such as Life request validation, gateway provisioning, download, process start, or online registration.
- Distinguish **shared with this account**, **companion running**, and **ready to connect**. A share may be listed even when its companion is offline. Process spawn alone cannot verify gateway registration or usable capture.
- Use platform-specific instructions and expose the host’s current service status through a safe, owner-authorized diagnostic. When a separate capture helper needs an OS grant, reveal the actual running binary and explain the restart and retest steps.
