import { type Browser, BrowserError } from "@/lib/browser-agent";

// A Browser with no Chrome: it records what it is asked to do (goto, the
// actions, close; not screenshots or url) and can fail on purpose.
// `screenshotsBeforeCrash`: the screenshot after that many throws, as when
// Chrome dies midway.

export const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

export function fakeBrowser(
  options: { screenshotsBeforeCrash?: number; start?: string } = {},
) {
  const calls: string[] = [];
  let url = options.start ?? "about:blank";
  let screenshots = 0;
  const browser: Browser = {
    goto: async (to) => {
      calls.push(`goto ${to}`);
      url = to;
    },
    screenshot: async () => {
      screenshots += 1;
      if (
        options.screenshotsBeforeCrash !== undefined &&
        screenshots > options.screenshotsBeforeCrash
      ) {
        throw new BrowserError(
          "Target page, context or browser has been closed",
        );
      }
      return PNG;
    },
    click: async (x, y) => void calls.push(`click ${x},${y}`),
    type: async (text) => void calls.push(`type ${text}`),
    press: async (key) => void calls.push(`press ${key}`),
    scroll: async (dy) => void calls.push(`scroll ${dy}`),
    wait: async (ms) => void calls.push(`wait ${ms}`),
    url: () => url,
    close: async () => void calls.push("close"),
  };
  return { browser, calls };
}
