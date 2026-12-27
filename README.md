# Phone Down

A personal screen time app that installs to your home screen. Set a daily goal, pause before you open an app, run focus sessions, and earn points towards your own rewards.

No accounts, ads or tracking. Your data stays in the browser on your phone.

## Put it on your phone

1. In this repo, go to **Settings > Pages**. Under **Branch**, pick `main` and `/ (root)`, then **Save**.
2. After a minute or two the app is live at `https://YOUR-USERNAME.github.io/REPO-NAME/`.
3. Open that link on your phone.
   - **iPhone:** in Safari, tap Share, then Add to Home Screen.
   - **Android:** in Chrome, open the menu, then tap Add to Home screen or Install.
4. Open it from your home screen and do the setup there.

## What it can't do

A web app can't read your screen time or block other apps. You type your screen time in, and the pause only happens when you open an app from Phone Down. For a hard block, use your phone's own app limits as well.

## Change things

- App list and links: `APPS` at the top of `app.js`
- Points: `POINTS` at the top of `app.js`
- Colours: the `:root` line in `style.css`

There's no build step. Edit a file, commit, and the new version shows up the second time you open the app.

## Backups

Go to Settings in the app and tap **Save a backup**. Clearing your browser data, or removing the app on iPhone, deletes your history.

The font is Bricolage Grotesque. Its licence is in `FONT-LICENSE.txt`.
