export function telHref(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export function whatsappHref(phone: string) {
  return `https://wa.me/${phone.replace(/\D/g, "")}`;
}

/** "Dubai, UAE — 2025", omitting whatever is missing. */
export function placeYear(location?: string, year?: string) {
  return [location, year].filter(Boolean).join(" — ");
}

export function displayUrl(url: string) {
  return url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");
}
