/**
 * WHAT   The reusable lesson components, in one import path.
 * TOPIC  Barrel module; a small, stable API shared by two parallel builders (2F, 2G).
 * HOW    import { RenderCounter, CodeBlock, Compare, SourceLink, Quiz } from '../../components/index.ts';
 */
export { CodeBlock, type CodeBlockProps } from './CodeBlock.tsx';
export { Compare, type CompareProps } from './Compare.tsx';
export {
  Callout,
  DemoFrame,
  LabeledSwitch,
  type CalloutProps,
  type DemoFrameProps,
  type LabeledSwitchProps,
} from './DemoFrame.tsx';
export { DemoBoundary, type DemoBoundaryProps } from './DemoBoundary.tsx';
export { Quiz, type QuizProps } from './Quiz.tsx';
export { RenderCounter, type RenderCounterProps } from './RenderCounter.tsx';
export { SourceLink, type SourceLinkProps } from './SourceLink.tsx';
