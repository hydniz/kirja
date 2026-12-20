/** Only browsers can open the app twice. */
export async function claimDatabase(_force: boolean): Promise<boolean> {
  return true;
}
