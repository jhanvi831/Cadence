# Cadence

**Cadence** is an offline-first Android-friendly focus and study tracker built to help you stay consistent without complicated productivity tools or noisy gamification.

It combines focus timers, daily goals, streaks, study analytics, reflection notes, and quick Android home-screen access in one installable app. Cadence can be used as a PWA on Android and works without an account or login.

> **Built entirely with Google AI Studio — no code was written manually.**
> The mind-blowing part: this entire app was created using a **mobile phone**. It is an Android app experience with widget and home-screen shortcut support.

## Why Cadence?

Cadence was created for people who want a simple focus tracker rather than another complex productivity system.

The goal is to make starting easy:

- Begin a 5-minute session when motivation is low
- Run a 25-minute Pomodoro or a 50-minute deep-focus block
- Track a stopwatch session
- Keep a daily streak without turning progress into pressure
- Review what was studied and decide the next tiny step

## Features

### Focus Timer

- 5-minute **Ignition** sessions
- 25-minute **Pomodoro** sessions
- 50-minute **Deep Focus** sessions
- Flexible stopwatch mode
- Start, pause, reset, and finish-early controls
- Subject selection and session notes
- Optional ambient sounds
- Breathing exercise and zen mode
- Timer state that persists locally

### Goals and Streaks

- Adjustable daily study goals
- Current and best streak tracking
- 14-day consistency score
- Streak shield/freeze tokens
- Yesterday streak rescue
- Evening anti-miss reminder
- Progress encouragement based on recent activity

### Widget and Android Shortcuts

- Live widget-style goal and streak preview
- Floating in-app mini-widget
- Installable Android PWA experience
- Home-screen quick-launch shortcuts for:
  - 5-minute start
  - 25-minute focus
  - Widget view

### Analytics

- 7-, 14-, and 30-day progress views
- Daily study bar chart
- 84-day activity heatmap
- Total time and completed session counts
- Subject-wise study breakdown
- Peak study time insights
- Daily goal history
- Optional 14-day sample data preview

### Daily Study Notes

- Record what was studied
- Set tomorrow's next micro-step
- Track whether the day felt focused, steady, or difficult
- Review recent journal entries
- Navigate between past dates

### Privacy and Local Storage

- No login required
- No cloud account required
- Study sessions, timer state, settings, and notes are stored in the browser
- Offline support after installation
- Backup export and import using JSON files
- Light and dark themes

## Install on Android

Cadence is an installable Progressive Web App (PWA).

1. Open the app in **Chrome on Android**.
2. Tap **Install App** or use the browser menu.
3. Choose **Install** or **Add to Home screen**.
4. Open Cadence like a normal app from your home screen.

The installation icon will provide quick-launch shortcuts for starting focus sessions and opening the widget view.

## Run Locally

### Requirements

- Node.js
- npm or Bun

### Using npm

```bash
npm install
npm run dev
```

### Using Bun

```bash
bun install
bun run dev
```

The development server uses Vite and is available on port `3000`.

To create a production build:

```bash
npm run build
```

To preview the production build:

```bash
npm run preview
```

## Tech Stack

- React
- TypeScript
- Vite
- Tailwind CSS
- Lucide icons
- Motion
- Vite PWA
- Browser Local Storage

## Data and Backup

Cadence stores data locally on the device/browser. Clearing browser data or uninstalling the app in a way that removes its site storage may remove your progress.

Use the **Widget & Goals** section to:

- Export a JSON backup
- Import a previously exported backup

## Project Story

Cadence started as a personal need: a calm, lightweight focus tracker for daily study.

It was made entirely in **Google AI Studio**, from app idea and interface to implementation, by giving instructions and refining the result directly from a **mobile phone**. No line of code was written manually.
