/**
 * Who wrote a stored Tinder message. Late-2026 exports hold both sides and
 * each row records its sender. Rows saved before sender tracking are
 * "unknown"; older exports held only the uploader's messages, so they read as
 * the uploader's. The numeric `to` value is a provider-local match reference,
 * not direction.
 */
export function getTinderMessageAuthor(message: {
  sender?: "user" | "match" | "unknown" | null;
}): "USER" | "MATCH" {
  return message.sender === "match" ? "MATCH" : "USER";
}
