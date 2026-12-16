// @description 同じ8ビットでも、数の読み方によって範囲が変わります。
import { ChoiceLab, BarChart } from '@reflectio/ui'

export default function Ranges() {
  return (
    <ChoiceLab
      label="8ビットの読み方"
      options={[
        {
          label: '符号なし',
          body: (
            <BarChart
              items={[
                { label: '0 以上（0〜255）', value: 256 },
                { label: '負の数', value: 0 },
              ]}
              max={256}
              unit="通り"
            />
          ),
        },
        {
          label: '2の補数',
          body: (
            <BarChart
              items={[
                { label: '0 以上（0〜127）', value: 128 },
                { label: '負の数（−128〜−1）', value: 128 },
              ]}
              max={256}
              unit="通り"
            />
          ),
        },
      ]}
    />
  )
}
