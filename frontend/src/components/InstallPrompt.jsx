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

function dismissed() {
  return Date.now() < Number(window.localStorage.getItem(DISMISS_KEY) || 0);
}

function rememberLater() {
  window.localStorage.setItem(DISMISS_KEY, String(Date.now() + WAIT_MS));
}

function isIosSafari() {
  const agent = window.navigator.userAgent || "";
  const ios = /iPad|iPhone|iPod/.test(agent) || (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
  const safari = /Safari/.test(agent) && !/CriOS|FxiOS|EdgiOS|OPiOS|Chrome|Android/.test(agent);
  return ios && safari;
}

export function InstallPrompt({ paused }) {
  const { confirm, alert, toast } = useAlert();
  const deferredRef = useRef(null);
  const askedRef = useRef(false);

  useEffect(() => {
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
    if (paused || askedOnce || askedRef.current || alreadyInstalled() || dismissed()) {
      return undefined;
    }

    const timer = window.setTimeout(async () => {
      if (askedOnce || askedRef.current || paused || alreadyInstalled() || dismissed()) {
        return;
      }
      askedOnce = true;
      askedRef.current = true;
      const deferred = deferredRef.current;
      if (deferred) {
        const ok = await confirm({
          title: "바로가기를 만들까요?",
          message: "바탕화면이나 홈 화면에 바로가기를 두면 다음에 앱처럼 바로 열 수 있습니다.",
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
        return;
      }
      if (isIosSafari()) {
        await alert({
          title: "홈 화면에 추가해 주세요",
          message: "아래 공유 버튼을 누른 다음 ‘홈 화면에 추가’를 선택하면 바로가기가 생깁니다.",
          confirmLabel: "확인",
          tone: "info",
        });
        rememberLater();
        return;
      }
      await alert({
        title: "바로가기를 만들 수 있습니다",
        message: "브라우저 메뉴에서 ‘앱 설치’ 또는 ‘바로가기 만들기’를 누르면 바탕화면에 생깁니다.",
        confirmLabel: "확인",
        tone: "info",
      });
      rememberLater();
    }, 1600);

    return () => window.clearTimeout(timer);
  }, [paused, alert, confirm, toast]);

  return null;
}
