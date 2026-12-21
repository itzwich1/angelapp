/** Hält das gerade aufgenommene Foto zwischen Dashboard und Erfassungsformular. */
let pending: File | undefined
export const setPendingPhoto = (f: File | undefined) => (pending = f)
export const takePendingPhoto = () => {
  const f = pending
  pending = undefined
  return f
}
