# Changelog — what shipped

> **Designer-facing release notes for Prototo (the CLI + iOS app).** This file is the source of truth
> for the "Release notes" section on the prototo.app landing page — the website's `update-changelog`
> skill copies new dated entries from here into its `RELEASES` array. Curate entries *here*, when the
> work is fresh, so the website just mirrors them.
>
> For engineering state → `STATUS.md`. For future ideas → `BACKLOG.md`. For risks → `RISKS.md`.

## How to write entries

- **Designer voice. Lead with what the designer gets, not how it works.** "Add libraries safely with one
  command." not "wrap expo install with peer-resolution." If a change is purely internal (refactors,
  tests, token plumbing, doc edits), it does **not** belong here.
- Each item is one tight sentence, typed **New** / **Improved** / **Fixed**. Within a day, list New first,
  then Improved, then Fixed.
- No em dashes, no "not X but Y", no AI tells (seamless, elevate, unlock, powerful, robust). Sentence case.
- Newest first. Work that hasn't shipped to designers yet lives under **Unreleased**; on release, move it
  under a dated heading (format: `May 28, 2026`) and bump the version.
- A line gets its date when **its own surface** ships: CLI, Prototo Desktop or prototo.app on release; the Prototo
  app only once it is live on the App Store. Don't hold shipped lines back for another surface's release.
- Dated headings feed `/admin/launch` (launch kit, weekly emails, LinkedIn and X posts): after dating lines, run the `launch-kit` skill in
  `~/Public/prototo-website`.

## Unreleased

- **New:** Design websites in Prototo. Open a Next.js or Vite project in Prototo Desktop, or start one with the new Website option, and it runs in a real browser pane beside your agent at phone, tablet and desktop widths.
- **New:** Point at anything on a web page and your agent is told what you clicked and where it lives in the code.
- **New:** Publish a web prototype and the link opens in any browser, on a laptop or a phone. No app needed to view it.
- **New:** The Flow view shows every page of a web project and the links between them, and Export flow shares them as one link.
- **New:** Try a web prototype on your own phone before publishing: Preview shows a code to scan on the same Wi-Fi.
- **New:** Web projects get the shared design profiles (Warm, Utility, Editorial, Expressive) as color and radius tokens, so an iPhone prototype and a website can share one look.
- **Improved:** Only making websites? Setup no longer asks for Xcode.
- **Improved:** A published prototype's source never includes secret files such as .env, wherever they sit in the project.

## October 25, 2026

- **New:** Prototo Desktop previews your prototype on the iPhone Duo simulator, folded or open, with the same taps and scrolls as any other iPhone.

## October 23, 2026

- **Fixed:** Opening a project made before October 22 in Prototo Desktop could leave it stuck on "Opening prototype", because the move to Expo SDK 58 stopped partway. The move now completes on its own; a project already stuck needs to be opened again after updating.

## October 22, 2026

- **New:** Prototypes now run on Expo SDK 58 and React Native 0.88. New projects, the Simulator and the Prototo app on iPhone move together: open a project in Prototo Desktop and it moves over by itself; in the terminal, run proto upgrade once.
- **New:** The Prototo app is built for iOS 27, so it launches and switches cleanly on the newest iPhones.
- **Improved:** Prototo now needs Node.js 22 or newer. Prototo Desktop checks for it on launch and tells you what to install; create-proto says so before anything else runs.
- **Fixed:** After this update, prototypes shared before it show "made with an older version of Prototo" in the app. Open the project in Prototo Desktop and click Publish once; the link stays the same.

## October 2, 2026

- **New:** Shared visual directions for prototypes, with consistent colours, typography and design notes across Prototo and ChatGPT.
- **Improved:** Prototypes get shared guidance for clearer layouts, native controls and restrained motion, while keeping your app’s own visual direction.
- **Improved:** Loading content can use accessible skeleton placeholders with motion that follows your iPhone settings.

- **New:** In the Prototo app, turn off the floating menu button in Account for clean screenshots and recordings. Shake your phone to open the menu any time.
- **Improved:** Your accent and brand colors can now have a light and a dark value, so prototypes with your own colors look right in dark mode too.
- **Fixed:** Setting your prototype to always light or always dark now applies to native controls, sheets and the top bar too.
- **Fixed:** In the Prototo app, going back to the first screen of a shared prototype after scrolling it no longer freezes on iOS 26.

## September 30, 2026

- **New:** proto open with a share link opens it in the Simulator, so you can check what you published without picking up your phone.
- **Improved:** Your agent can now tap and scroll your prototype in the Simulator to check its own work, from content further down a screen to buttons and going back.

## September 29, 2026

- **New:** New projects come with a Components screen. Tap See the components on Home to try every built-in, from buttons and sheets to pickers and alerts, in your own colors. Components you build show up there too, ready to reuse.
- **Improved:** Asking your agent for a new accent, colors, corner radius or spacing now changes the components on screen, not just the design notes.
- **Fixed:** Going back to Home after scrolling it no longer freezes your prototype on iOS 26. New projects use compact titles at the top of each screen.

## September 28, 2026

- **New:** Buttons and sheets are now Apple's own. Buttons render in Liquid Glass, and a Modal opens as a bottom sheet that fits its content.
- **New:** Four native controls for prototypes: a segmented Picker, a DatePicker, a pull-down Menu, and an Alert.
- **New:** Shake your phone while a prototype is open to refresh it or exit to Home, the same menu as the floating button.
- **Improved:** In the Prototo app, swipe a prototype in Recently viewed to remove it.
- **Fixed:** proto start leaves Prototo alone on the Simulator when it is already up to date. The app stays open and its icon stays put. It still refreshes itself when a newer Prototo is out for your project.
- **Improved:** Prototo Desktop now says what it is doing while your prototype gets ready. The Simulator pane shows "Prototo is getting ready" with each step, from putting Prototo on the Simulator to loading your prototype, and the terminal stays ready for you.
- **Improved:** When a prototype of yours needs an update, the Prototo app, your account page, the share page and the email all say the same thing: open it in Prototo Desktop, then click Publish. The link stays the same, and re-publishing a link you already shared works on every plan.

## September 27, 2026

- **New:** Publish can export your flow in the same go. Turn on Export flow in the Publish dialog and Prototo Desktop captures every screen after your app is live, then shows both links. Export flow on its own knows when nothing changed and hands you the link straight away.
- **Improved:** The Publish dialog is one flow for every plan: Team or Just me when you have a team, Export flow when your prototype has three or more screens. A re-opened link says when it was published.
- **Improved:** Just me is part of Plus. On Plus or Team, Publish asks whether a prototype goes to your team page or stays with you, and the notes reviewers leave on your flow are on for Plus designers. Viewing and exporting a flow stays free for everyone.

## September 26, 2026

- **Fixed:** After an update, a remixed prototype opens on its updated packages instead of a stale bundle with Worklets errors.

## September 25, 2026

- **Fixed:** Export flow takes each screen's picture at the same moment it always did, so a looping animation (the starter logo) no longer comes out blank in your flow.
- **Improved:** Your flow link shows which button goes where. Export flow again and each link leaves the screen at its button, outlined on the picture; several links into one screen join into a single arrow, and a header button counts too.
- **Fixed:** Adding a library that needs a build step (like Skia) no longer leaves your project reporting an error on every install. `proto add` allows the build and installs again; `proto start` and `proto upgrade` repair projects that were already affected.
- **New:** A remix remembers where it came from. Publish a remix and the share page, the link preview, and your team page all say which prototype it was made from and by whom.
- **New:** Your share link shows the prototype itself. When you publish with the Simulator running, a picture of the screen goes with it, on the share page, in the link preview when you paste it into iMessage or Slack, and in your library.
- **New:** On a Team plan, publishing asks where it goes: Team, so everyone on your team sees it, or Just me. In the terminal, `proto share --private` keeps one to yourself.
- **New:** Remix a teammate's prototype. On a Team plan, every prototype anyone publishes shows up on your team page, and `proto remix <link>` gives you your own copy to build on. It gets its own link the first time you share it.
- **New:** Prototypes can react to motion. Tilt, shake, and step counting work in the Prototo app on iPhone. The Simulator has no motion sensors, so publish and open the link on your phone to feel it.
- **New:** Prototypes now run on Expo SDK 57 and React Native 0.86. New projects, the Simulator, and the Prototo app on iPhone all move together; run proto start once and the Simulator updates itself.
- **Improved:** Animations and gestures use less memory. The previous release could balloon memory use in prototypes with motion, which is fixed in this one.
- **Improved:** Sliders and toggles now follow the value your code sets, even after you have dragged them.
- **Fixed:** After this update, prototypes shared before it show "made with an older version of Prototo" in the app. Open the project in Prototo Desktop and click Publish once; the link works as before.
- **New:** Point and edit in Prototo Desktop. Turn on the preview's accessibility overlay, tap any element, and a tag naming it (with the screen file and line that draws it) appears right in the terminal prompt. Keep typing what you want changed and press Enter.
- **Improved:** Point and edit answers faster, so the screen file and line usually land before you start typing.
- **Improved:** In the Prototo app, a prototype that its designer has since removed is tagged Removed in Recently viewed instead of looking live until you tap it.
- **Fixed:** On the newest Xcode, proto start brings the Simulator window forward again after starting it.

## July 14, 2026

- **New:** New projects now work with OpenAI Codex as well as Claude Code. Both agents get the same design instructions and the same preview tools, so you can build with the AI subscription you already have.
- **Improved:** Your existing projects gain Codex support automatically the next time you run proto start. Nothing to reinstall or re-create.
- **Fixed:** Project notes now describe sharing correctly: your link opens in the free Prototo app on iPhone, running natively, instead of the retired browser stream.

## July 5, 2026

- **Improved:** proto share publishes your prototype straight to your account, so sharing works as soon as you sign in.
- **Fixed:** proto start sets up the iPhone Simulator on a new Mac for you, instead of stopping with an error.
- **Fixed:** Signing in from proto login now completes every time, including with Google.

## June 18, 2026

- **New:** Rotate your prototype to landscape, or lock a screen to portrait or landscape, with screen orientation.

## June 17, 2026

- **New:** Run `proto upgrade` to update Prototo to the latest version in one step.
- **New:** Prototo now tells you when an update is ready, and what's new, when you run proto start.

## June 16, 2026

- **New:** Record your prototype right in the Simulator with `proto record`. It captures the screen, then opens Studio where you wrap it and export a clip to share. Free records up to 30 seconds, Plus up to 3 minutes.

## June 14, 2026

- **New:** Share a prototype with `proto share`. It gives you a link anyone can open in their browser to watch the real thing run live, no install needed.

## June 13, 2026

- **New:** Sign in with `proto login` so the prototypes you share are saved to your account.
- **Fixed:** Sharing a prototype works again now that it signs you in first.

## June 11, 2026

- **Improved:** Prototo now runs on the newest Expo and React Native, so prototypes get the latest native components and fixes.
- **Improved:** Existing projects keep working as they are. To pick up the new foundation, create a fresh project with `npm create proto@latest`.

## June 10, 2026

- **New:** Add images, video, maps, location, the camera, and sound to any prototype — no setup needed.
- **New:** Add extra tools to a prototype safely — Prototo picks the right version for you and lets you know if it needs a newer app first.
- **New:** Use vector graphics and SVG icons anywhere in your designs.
- **New:** Dark mode: every prototype automatically matches the device's light or dark setting.
- **Improved:** Prototo now checks its own screens and catches layout and contrast problems before you see them.
- **Improved:** Choose from three built-in themes, including a clean, minimal one.

## May 28, 2026

- **Fixed:** Fixed broken placeholder images that stopped fresh projects from building.
- **Fixed:** Fixed a packaging issue that could break installs of new projects.

## May 27, 2026

- **New:** Motion, gestures, Lottie animations, and canvas drawing, built into every new prototype.
- **New:** New projects scaffold with a DESIGN.md so Claude Code follows your design system from the first prompt.
- **Fixed:** Deep imports inside your project resolve correctly again.

## May 26, 2026

- **Improved:** Cleaner welcome screen with copy written for designers.
- **Improved:** Cold launch drops you straight to your running dev servers.
- **Fixed:** Live preview connects reliably on the same Wi-Fi network.

## May 25, 2026

- **New:** Viewer mode: open a shared prototype straight from a link on your device.
- **New:** Real app icon and splash screen.
- **Fixed:** New project setup works smoothly with the latest pnpm.
