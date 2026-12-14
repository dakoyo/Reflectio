// IndexedDB can contain Blob values from earlier installations.
export type Binary = ArrayBuffer | Blob
export const asBlob = (data: Binary, type: string) =>
  data instanceof Blob ? data : new Blob([data], { type })
export const byteLength = (data: Binary) =>
  data instanceof Blob ? data.size : data.byteLength
export const asBuffer = async (data: Binary) =>
  data instanceof Blob ? data.arrayBuffer() : data
