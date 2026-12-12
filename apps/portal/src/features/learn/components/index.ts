/**
 * WHAT   The reusable lesson components, in one import path.
 * TOPIC  Barrel module; one small, stable API for every lesson.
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
export { LogView, Prose, Stat, Toolbar } from './LessonParts.tsx';
export { Quiz, type QuizProps } from './Quiz.tsx';
export { RenderCounter, type RenderCounterProps } from './RenderCounter.tsx';
export { SourceLink, type SourceLinkProps } from './SourceLink.tsx';
