// @description 「次へ」で桁を増やして、並び方を見比べましょう。
import { Playground, StepPlayer, Hint } from '@reflectio/ui'

export default function Double() {
  return (
    <Playground>
      <StepPlayer
        steps={[
          { title: '1ビットなら2通り', body: '0、1' },
          { title: '2ビットなら4通り', body: '00、01、10、11' },
          {
            title: '3ビットなら8通り',
            body: '000、001、010、011、100、101、110、111',
          },
        ]}
      />
      <Hint label="なぜ2倍になる？">
        元の並びの先頭に 0 を付けた組と、1 を付けた組ができるからです。
      </Hint>
    </Playground>
  )
}
