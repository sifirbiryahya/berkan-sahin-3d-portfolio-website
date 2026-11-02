import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "CV",
};

/** Placeholder for the CV interior page (stages 2-3). */
export default function CvPage() {
  return (
    <>
      <h1 className="font-serif text-4xl font-semibold">CV</h1>
      <p className="mt-4">Eğitim, deneyim ve yeteneklerim yakında burada.</p>
    </>
  );
}
