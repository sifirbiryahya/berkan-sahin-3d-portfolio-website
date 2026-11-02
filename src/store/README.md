# src/store

İstemci durumu (Zustand) ve saf durum makineleri (ör. `navigation/`). React ve three'ye bağımlı olmayan mantık burada kalır; böylece Vitest ile doğrudan test edilir.

`src/components`, `src/three` ve `src/app` import **edilemez** (ADR-0004).
