// @description グラフをタップするか、スライダーでビット数を変えてみましょう。
import { PointGraph } from '@reflectio/ui'

const points = Array.from({ length: 8 }, (_, i) => ({
  label: i + 1 + 'ビット',
  value: 2 ** (i + 1),
}))

export default function Growth() {
  return (
    <PointGraph label="表現できるパターンの数" points={points} initial={3}>
      {({ value }) => (
        <p>
          0 から {value - 1} までの {value} 通りです。
        </p>
      )}
    </PointGraph>
  )
}
