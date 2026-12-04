export type MotionClipMetadata = Record<string, unknown>;

/** Read the animation extras from the GLB JSON chunk, like Wartool CastPreview.motionInfo. */
export const motionClipMetadataFromGlb = (
  buffer: ArrayBuffer,
): MotionClipMetadata => {
  const view = new DataView(buffer);
  if (buffer.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67)
    throw new Error('Motion asset is not a valid GLB');
  if (view.getUint32(4, true) !== 2)
    throw new Error('Motion GLB must use version 2');
  const chunkLength = view.getUint32(12, true);
  const chunkType = view.getUint32(16, true);
  if (chunkType !== 0x4e4f534a || 20 + chunkLength > buffer.byteLength)
    throw new Error('Motion GLB JSON chunk is invalid');
  const jsonText = new TextDecoder()
    .decode(new Uint8Array(buffer, 20, chunkLength))
    .trimEnd();
  const document: unknown = JSON.parse(jsonText);
  if (typeof document !== 'object' || document === null)
    throw new Error('Motion GLB JSON document is invalid');
  const animations = (document as { animations?: unknown }).animations;
  if (!Array.isArray(animations))
    throw new Error('Motion GLB has no animation records');
  const first = animations[0];
  if (typeof first !== 'object' || first === null)
    throw new Error('Motion GLB has no first animation record');
  const extras = (first as { extras?: unknown }).extras;
  if (typeof extras !== 'object' || extras === null || Array.isArray(extras))
    return {};
  return extras as MotionClipMetadata;
};

export const fetchMotionClipMetadata = async (
  url: string,
): Promise<MotionClipMetadata> => {
  const response = await fetch(url);
  if (!response.ok)
    throw new Error(`Failed to load motion metadata (${response.status})`);
  return motionClipMetadataFromGlb(await response.arrayBuffer());
};
