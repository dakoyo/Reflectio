CPUが足し算の命令を1つ実行する流れを追います。主記憶はCPUの外側にあり、この図では命令が通る主な部品に絞っています。

:::interactive
src: components/cpu-steps.json
title: 命令を順に追う
:::
:::interactive
src: components/cpu-space.json
title: 処理を担当する部品
:::

命令を読み出すフェッチと、命令の意味を読み解くデコードを経て、CPUは指定された処理を実行します。
