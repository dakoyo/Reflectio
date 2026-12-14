// The frame can only persist the integer displayed by this particular control.
export function acceptMessage(
  event: Pick<MessageEvent, 'source' | 'origin' | 'data'>,
  source: MessageEventSource | null,
  token: string,
  max: number,
): number | null {
  if (!source || event.source !== source || event.origin !== 'null') return null
  const data: unknown = event.data
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    Object.keys(data).sort().join(',') !== 'token,type,v,value'
  )
    return null
  if (
    !('v' in data) ||
    data.v !== 1 ||
    !('type' in data) ||
    data.type !== 'set' ||
    !('token' in data) ||
    data.token !== token ||
    !('value' in data) ||
    typeof data.value !== 'number' ||
    !Number.isInteger(data.value) ||
    data.value < 0 ||
    data.value > max
  )
    return null
  return data.value
}
export function rateGate() {
  let start = 0,
    count = 0
  return (now: number) => {
    if (now - start >= 1000) {
      start = now
      count = 0
    }
    return ++count <= 12
  }
}
