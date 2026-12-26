import { decodePack, type Manifest, type PackTable } from '../../shared/pack.ts';

/** Downloads (or reads from the offline copy) every scenario. onProgress goes from 0 to 1. */
export async function loadTables(onProgress: (share: number) => void): Promise<PackTable[]> {
  const get = async (path: string) => {
    const r = await fetch(`${import.meta.env.BASE_URL}packs/${path}`);
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r;
  };
  const manifest = (await (await get('manifest.json')).json()) as Manifest;
  const total = manifest.files.reduce((n, f) => n + f.bytes, 0);
  let done = 0;
  const packs = await Promise.all(
    manifest.files.map(async (f) => {
      const tables = decodePack(await (await get(f.path)).arrayBuffer());
      done += f.bytes;
      onProgress(done / total);
      return tables;
    }),
  );
  return packs.flat();
}
