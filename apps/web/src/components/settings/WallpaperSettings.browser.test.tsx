import { expect, it } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { clearWallpaper, getWallpaperSnapshot, setWallpaperLook } from "../../appWallpaper";
import { WallpaperSettings } from "./WallpaperSettings";

const picture = () =>
  new File(
    [
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="red"/></svg>',
    ],
    "picture.svg",
    { type: "image/svg+xml" },
  );

const layerStyle = () => document.getElementById("app-wallpaper-layer")?.style;

const resetWallpaperAfter = () => ({
  [Symbol.asyncDispose]: async () => {
    await clearWallpaper();
    setWallpaperLook({ x: 50, y: 50, zoom: 100 });
  },
});

it("moves the wallpaper by dragging the preview and recentres on double click", async () => {
  await using _wallpaper = resetWallpaperAfter();
  await using screen = await render(<WallpaperSettings />);
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("missing file input");
  await userEvent.upload(input, picture());

  const zoom = screen.getByRole("slider", { name: "缩放" });
  await expect.element(zoom).toBeInTheDocument();
  await userEvent.fill(zoom, "200");
  expect(getWallpaperSnapshot().zoom).toBe(200);

  const preview = screen.getByRole("slider", { name: "背景位置" });
  const box = preview.element().getBoundingClientRect();
  await userEvent.dragAndDrop(preview, preview, {
    sourcePosition: { x: box.width / 2, y: box.height / 2 },
    targetPosition: { x: box.width / 2 + box.width / 4, y: box.height / 2 - box.height / 5 },
  });

  const { x, y } = getWallpaperSnapshot();
  expect(x).toBeLessThan(50);
  expect(y).toBeGreaterThan(50);
  expect(layerStyle()?.backgroundPosition).toBe(`${x}% ${y}%`);
  expect(layerStyle()?.transform).toBe("scale(2)");
  expect(JSON.parse(localStorage.getItem("app-wallpaper-prefs") ?? "{}")).toMatchObject({
    x,
    y,
    zoom: 200,
  });

  await userEvent.dblClick(preview);
  expect(layerStyle()?.backgroundPosition).toBe("50% 50%");
});

it("nudges the wallpaper with the arrow keys and stays within the picture", async () => {
  await using _wallpaper = resetWallpaperAfter();
  await using screen = await render(<WallpaperSettings />);
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("missing file input");
  await userEvent.upload(input, picture());

  const preview = screen.getByRole("slider", { name: "背景位置" });
  await expect.element(preview).toBeInTheDocument();
  (preview.element() as HTMLElement).focus();
  await userEvent.keyboard("{ArrowRight}{ArrowDown}");
  expect(getWallpaperSnapshot()).toMatchObject({ x: 45, y: 45 });

  setWallpaperLook({ x: 2 });
  await userEvent.keyboard("{ArrowRight}");
  expect(getWallpaperSnapshot().x).toBe(0);
});
