// An Auth UID must be usable as one Firestore document path segment.
export function isOwnerUid(value:unknown):value is string {
  return typeof value==='string' && value.length>0 && value.length<=128 &&
    !/[\/\0]/.test(value) && value!=='.' && value!=='..' && !/^__.*__$/.test(value);
}
