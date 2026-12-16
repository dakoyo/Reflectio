// @description 10進数を10から11に動かして、どの桁が変わるか確かめましょう。
import { Playground, Slider, BitBoard, useLearningState } from '@reflectio/ui'

export default function BinaryLab() {
  const [value, setValue] = useLearningState('value', 10)
  const weights = [128, 64, 32, 16, 8, 4, 2, 1].filter(
    (weight) => value & weight,
  )
  return (
    <Playground>
      <BitBoard value={value} />
      <p>
        {value} = {weights.join(' + ') || '0'}
      </p>
      <Slider
        label="10進数"
        min={0}
        max={255}
        value={value}
        onChange={setValue}
      />
    </Playground>
  )
}
