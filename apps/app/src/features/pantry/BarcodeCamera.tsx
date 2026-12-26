/** The apps have no live view, they read the barcode from a photo. */
export const canFilm = () => false;

export function BarcodeCamera(_: { onCode: (code: string) => void; onFail: () => void }) {
  return null;
}
