import { useEffect, useRef } from "react";
import { useAlert } from "../context/AlertContext.jsx";

const DISMISS_KEY = "family-calendar-install-until";
const WAIT_MS = 14 * 24 * 60 * 60 * 1000;
let askedOnce = false;

function alreadyInstalled() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: minimal-ui)").matches ||
    window.navigator.standalone === true
  );
}

function isIos() {
  const agent = window.navigator.userAgent || "";
  return (
    /iPad|iPhone|iPod/.test(agent) ||
    (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1)
  );
}

function isAndroidPhone() {
  const agent = window.navigator.userAgent || "";
  return /Android/i.test(agent) && /Mobile/i.test(agent) && !isIos();
}

function dismissed() {
  return Date.now() < Number(window.localStorage.getItem(DISMISS_KEY) || 0);
}

function rememberLater() {
  window.localStorage.setItem(DISMISS_KEY, String(Date.now() + WAIT_MS));
}

export function InstallPrompt({ paused }) {
  const { confirm, toast } = useAlert();
  const deferredRef = useRef(null);
  const askedRef = useRef(false);

  useEffect(() => {
    if (!isAndroidPhone()) {
      return undefined;
    }

    function onPrompt(event) {
      event.preventDefault();
      deferredRef.current = event;
    }

    function onInstalled() {
      deferredRef.current = null;
      window.localStorage.setItem(DISMISS_KEY, String(Date.now() + 10 * 365 * 24 * 60 * 60 * 1000));
    }

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!isAndroidPhone() || paused || askedOnce || askedRef.current || alreadyInstalled() || dismissed()) {
      return undefined;
    }

    const timer = window.setTimeout(async () => {
      if (!isAndroidPhone() || askedOnce || askedRef.current || paused || alreadyInstalled() || dismissed()) {
        return;
      }
      const deferred = deferredRef.current;
      if (!deferred) {
        return;
      }
      askedOnce = true;
      askedRef.current = true;
      const ok = await confirm({
        title: "바로가기를 만들까요?",
        message: "홈 화면에 바로가기를 두면 다음에 앱처럼 바로 열 수 있습니다.",
        confirmLabel: "설치",
        cancelLabel: "나중에",
        tone: "info",
      });
      if (!ok) {
        rememberLater();
        return;
      }
      deferred.prompt();
      const choice = await deferred.userChoice.catch(() => ({ outcome: "dismissed" }));
      deferredRef.current = null;
      if (choice.outcome === "accepted") {
        toast("바로가기를 만들었습니다.", "success");
      } else {
        rememberLater();
      }
    }, 1600);

    return () => window.clearTimeout(timer);
  }, [paused, confirm, toast]);

  return null;
}
