export async function deliverGroupSceneItems(items, options = {}) {
  const deliverCharacterReply = options.deliverCharacterReply;
  const markDelivered = options.markDelivered;
  if (typeof deliverCharacterReply !== "function") {
    throw new TypeError("deliverCharacterReply must be a function");
  }
  let lastMessage = null;
  for (const item of Array.isArray(items) ? items : []) {
    lastMessage = await deliverCharacterReply(item);
    if (item?.row?.id && typeof markDelivered === "function") {
      await markDelivered(item.row.id);
    }
  }
  return lastMessage;
}
