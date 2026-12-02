let enginePromise;
export function getTracker() {
  if (!enginePromise) enginePromise = createTracker().catch(error => {
    enginePromise = undefined;
    throw error;
  });
  return enginePromise;
}
async function createTracker() {
  const {FaceLandmarker, FilesetResolver} = await import('./vendor/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks(new URL('./vendor/wasm', import.meta.url).href);
  const modelAssetPath = new URL('./assets/face_landmarker.task', import.meta.url).href;
  const options = {runningMode:'VIDEO', numFaces:1, minFaceDetectionConfidence:.5, minTrackingConfidence:.5};
  try {
    return await FaceLandmarker.createFromOptions(files, {...options, baseOptions:{modelAssetPath, delegate:'GPU'}});
  } catch {
    return await FaceLandmarker.createFromOptions(files, {...options, baseOptions:{modelAssetPath, delegate:'CPU'}});
  }
}
