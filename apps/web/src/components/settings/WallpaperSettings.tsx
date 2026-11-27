// oxlint-disable t3code/no-untranslated-copy -- personal fork settings, Chinese only
import type { CSSProperties, KeyboardEvent, PointerEvent } from "react";
import { useRef, useState, useSyncExternalStore } from "react";

import {
  clearWallpaper,
  DEFAULT_WALLPAPER_OPACITY,
  getWallpaperSnapshot,
  MAX_WALLPAPER_BLUR,
  MAX_WALLPAPER_OPACITY,
  MAX_WALLPAPER_ZOOM,
  MIN_WALLPAPER_OPACITY,
  MIN_WALLPAPER_ZOOM,
  setWallpaperImage,
  setWallpaperLook,
  subscribeWallpaper,
  wallpaperPlacement,
} from "../../appWallpaper";
import { Button } from "../ui/button";
import { SettingResetButton, SettingsRow, SettingsSection } from "./settingsLayout";

const sliderStyle = (value: number, min: number, max: number) => {
  const ratio = (value - min) / (max - min);
  return {
    "--settings-slider-progress": `${ratio * 100}%`,
    "--settings-slider-fill-offset": `${0.5 - ratio}rem`,
  } as CSSProperties;
};

const ERRORS: Record<string, string> = {
  "not-an-image": "请选择图片文件。",
  "too-large": "图片不能超过 20 MB。",
};

const KEY_STEPS: Record<string, [number, number]> = {
  ArrowLeft: [5, 0],
  ArrowRight: [-5, 0],
  ArrowUp: [0, 5],
  ArrowDown: [0, -5],
};

/** A small copy of the window; dragging the picture inside it moves the real wallpaper. */
function WallpaperPositioner(props: {
  url: string;
  x: number;
  y: number;
  zoom: number;
  blur: number;
}) {
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const aspect =
    typeof window === "undefined" ? 16 / 10 : window.innerWidth / Math.max(1, window.innerHeight);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { px: event.clientX, py: event.clientY, x: props.x, y: props.y };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start) return;
    const box = event.currentTarget.getBoundingClientRect();
    // The picture follows the pointer, so dragging right reveals more of its left side.
    setWallpaperLook({
      x: start.x - ((event.clientX - start.px) / box.width) * 100,
      y: start.y - ((event.clientY - start.py) / box.height) * 100,
    });
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = KEY_STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    setWallpaperLook({ x: props.x + step[0], y: props.y + step[1] });
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label="背景位置"
      aria-valuetext={`横向 ${Math.round(props.x)}%，纵向 ${Math.round(props.y)}%`}
      className="relative w-full cursor-grab touch-none overflow-hidden rounded-md border border-border outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:cursor-grabbing sm:w-52"
      style={{ aspectRatio: String(aspect) }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onDoubleClick={() => setWallpaperLook({ x: 50, y: 50 })}
      onKeyDown={onKeyDown}
    >
      <div
        aria-hidden
        className="absolute inset-0 bg-cover bg-no-repeat"
        style={{ backgroundImage: `url("${props.url}")`, ...wallpaperPlacement(props) }}
      />
    </div>
  );
}

export function WallpaperSettings() {
  const wallpaper = useSyncExternalStore(subscribeWallpaper, getWallpaperSnapshot);
  const fileInput = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      await setWallpaperImage(file);
    } catch (cause) {
      const key = cause instanceof Error ? cause.message : "";
      setError(ERRORS[key] ?? "保存图片失败。");
    }
  };

  return (
    <SettingsSection id="appearance-wallpaper" title="背景图片">
      <SettingsRow
        title="图片"
        description={
          error ??
          (wallpaper.name
            ? `当前：${wallpaper.name}`
            : "选一张图片作为整个应用的背景，只存在这台电脑上。")
        }
        control={
          <div className="flex items-center gap-2">
            {wallpaper.url ? (
              <div
                aria-hidden
                className="h-8 w-12 shrink-0 rounded-md border border-border bg-cover bg-center"
                style={{ backgroundImage: `url("${wallpaper.url}")` }}
              />
            ) : null}
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                void pick(event.currentTarget.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
            <Button size="sm" variant="outline" onClick={() => fileInput.current?.click()}>
              {wallpaper.url ? "更换" : "选择图片"}
            </Button>
            {wallpaper.url ? (
              <Button size="sm" variant="ghost" onClick={() => void clearWallpaper()}>
                移除
              </Button>
            ) : null}
          </div>
        }
      />
      {wallpaper.url ? (
        <>
          <SettingsRow
            title="可见度"
            description="越高图片越明显，文字越难看清。"
            resetAction={
              wallpaper.opacity !== DEFAULT_WALLPAPER_OPACITY ? (
                <SettingResetButton
                  ariaLabel="恢复默认可见度"
                  onClick={() => setWallpaperLook({ opacity: DEFAULT_WALLPAPER_OPACITY })}
                />
              ) : null
            }
            control={
              <div className="flex w-full items-center gap-3 sm:w-52">
                <output
                  className="min-w-12 rounded-md bg-muted px-2 py-1 text-center font-mono text-xs font-medium tabular-nums text-foreground"
                  htmlFor="wallpaper-opacity"
                >
                  {wallpaper.opacity}%
                </output>
                <input
                  aria-label="可见度"
                  className="settings-slider min-w-0 flex-1"
                  id="wallpaper-opacity"
                  type="range"
                  min={MIN_WALLPAPER_OPACITY}
                  max={MAX_WALLPAPER_OPACITY}
                  step={1}
                  value={wallpaper.opacity}
                  style={sliderStyle(
                    wallpaper.opacity,
                    MIN_WALLPAPER_OPACITY,
                    MAX_WALLPAPER_OPACITY,
                  )}
                  onChange={(event) =>
                    setWallpaperLook({ opacity: Number(event.currentTarget.value) })
                  }
                />
              </div>
            }
          />
          <SettingsRow
            title="位置"
            description="拖动预览里的图片来调整显示哪一部分，也可以用方向键；双击回到居中。放大后上下左右都能移动。"
            resetAction={
              wallpaper.x !== 50 || wallpaper.y !== 50 ? (
                <SettingResetButton
                  ariaLabel="回到居中"
                  onClick={() => setWallpaperLook({ x: 50, y: 50 })}
                />
              ) : null
            }
            control={<WallpaperPositioner {...wallpaper} url={wallpaper.url} />}
          />
          <SettingsRow
            title="缩放"
            description="放大后能看到的范围变小，可以挑图片里的一块当背景。"
            resetAction={
              wallpaper.zoom !== MIN_WALLPAPER_ZOOM ? (
                <SettingResetButton
                  ariaLabel="恢复原始大小"
                  onClick={() => setWallpaperLook({ zoom: MIN_WALLPAPER_ZOOM })}
                />
              ) : null
            }
            control={
              <div className="flex w-full items-center gap-3 sm:w-52">
                <output
                  className="min-w-12 rounded-md bg-muted px-2 py-1 text-center font-mono text-xs font-medium tabular-nums text-foreground"
                  htmlFor="wallpaper-zoom"
                >
                  {wallpaper.zoom}%
                </output>
                <input
                  aria-label="缩放"
                  className="settings-slider min-w-0 flex-1"
                  id="wallpaper-zoom"
                  type="range"
                  min={MIN_WALLPAPER_ZOOM}
                  max={MAX_WALLPAPER_ZOOM}
                  step={5}
                  value={wallpaper.zoom}
                  style={sliderStyle(wallpaper.zoom, MIN_WALLPAPER_ZOOM, MAX_WALLPAPER_ZOOM)}
                  onChange={(event) =>
                    setWallpaperLook({ zoom: Number(event.currentTarget.value) })
                  }
                />
              </div>
            }
          />
          <SettingsRow
            title="模糊"
            description="模糊一些更不抢眼。"
            resetAction={
              wallpaper.blur !== 0 ? (
                <SettingResetButton
                  ariaLabel="取消模糊"
                  onClick={() => setWallpaperLook({ blur: 0 })}
                />
              ) : null
            }
            control={
              <div className="flex w-full items-center gap-3 sm:w-52">
                <output
                  className="min-w-12 rounded-md bg-muted px-2 py-1 text-center font-mono text-xs font-medium tabular-nums text-foreground"
                  htmlFor="wallpaper-blur"
                >
                  {wallpaper.blur}px
                </output>
                <input
                  aria-label="模糊"
                  className="settings-slider min-w-0 flex-1"
                  id="wallpaper-blur"
                  type="range"
                  min={0}
                  max={MAX_WALLPAPER_BLUR}
                  step={1}
                  value={wallpaper.blur}
                  style={sliderStyle(wallpaper.blur, 0, MAX_WALLPAPER_BLUR)}
                  onChange={(event) =>
                    setWallpaperLook({ blur: Number(event.currentTarget.value) })
                  }
                />
              </div>
            }
          />
        </>
      ) : null}
    </SettingsSection>
  );
}
