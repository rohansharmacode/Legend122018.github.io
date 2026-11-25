/*
 * Copy the owner's email address. Used by the Summary, the Contact window and the Console.
 * The clipboard is missing on pages that are not served securely, so failure is a normal case.
 */
import { identity } from '../../content/site';

/** Copy the address. Gives true when the clipboard took it. */
export async function copyAddress(): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(identity.email);
    return true;
  } catch {
    return false;
  }
}
