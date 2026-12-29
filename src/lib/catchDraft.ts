/**
 * Hält einen angefangenen Fang fest, während aus dem Formular heraus ein neues Turnier angelegt wird.
 * Sonst wären Foto und Eingaben nach der Rückkehr weg.
 */
export interface CatchDraft {
  editId?: number
  photo?: { photo: Blob; thumb: Blob }
  speciesId: string
  newSpecies: string
  length: string
  weight: string
  date: string
  time: string
  water: string
  location?: { lat: number; lng: number; acc: number }
  /** undefined: Vorschlag übernehmen, null: bewusst kein Turnier */
  tournament?: number | null
}

let draft: CatchDraft | undefined

export const setCatchDraft = (d: CatchDraft | undefined) => {
  draft = d
}
export const getCatchDraft = () => draft
