import React from 'react';
import {Composition} from 'remotion';
import {DURATION, FPS, HEIGHT, Improve, WIDTH} from './Improve';

export const Root: React.FC = () => (
  <Composition id="Improve" component={Improve} durationInFrames={DURATION} fps={FPS} width={WIDTH} height={HEIGHT} defaultProps={{guides: false}} />
);
