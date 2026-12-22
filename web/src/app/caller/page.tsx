// The page the Android pop-up opens: <web>/caller#n=<number> (android/app/src/main/java/app/callcheck/CallPopup.kt).
// It always opens on a phone, so it shows Pavan's phone screen for the caller check. The number is read in
// lib/caller.ts, kept in memory only for the 1600 rule, and never stored or sent.
export { default } from "../m/caller/page";
