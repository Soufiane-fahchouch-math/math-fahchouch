// Extra controls of the lesson page, kept apart so features can be added
// without touching lesson.js:
//   paragraphControls → under each § (B5: understood / not understood)
//   lessonHeaderExtras → lesson header buttons (B7: favorite)

/** Controls shown at the end of a paragraph. */
export function paragraphControls(/* lessonKey, paragraph */) {
  return null;
}

/** Buttons shown in the lesson header. */
export function lessonHeaderExtras(/* lessonKey, lesson, path */) {
  return [];
}
