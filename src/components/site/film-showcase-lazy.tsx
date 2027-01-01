"use client";

import dynamic from "next/dynamic";

/**
 * The film section's code is fetched only when there are films to show; it is
 * still rendered on the server, so the section is in the HTML from the start.
 * A homepage without films therefore loads exactly what it did before.
 */
export const FilmShowcase = dynamic(() => import("./film-showcase").then((m) => m.FilmShowcase));
