import React from "react";
import { Composition } from "remotion";
import { LyubovOrlovaShort, LYUBOV_FRAMES } from "./videos/lyubov/Bridge";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="LyubovOrlovaShort" component={LyubovOrlovaShort} durationInFrames={LYUBOV_FRAMES} fps={30} width={1080} height={1920} />
  </>
);
