// Type surface for course authors. The sandbox supplies the implementation.
import type { createUI } from './ui'
export { Playground, Slider, BitBoard } from './ui'
export declare const useLearningState: ReturnType<
  typeof createUI
>['useLearningState']

type Kit = ReturnType<typeof createUI>
export declare const PointGraph: Kit['PointGraph']
export declare const StepPlayer: Kit['StepPlayer']
export declare const ChoiceLab: Kit['ChoiceLab']
export declare const BarChart: Kit['BarChart']
export declare const Hint: Kit['Hint']
export declare const BitLab: Kit['BitLab']
export declare const LogicGate: Kit['LogicGate']
