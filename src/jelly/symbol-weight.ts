import type { SymbolViewProps, SymbolWeight } from "expo-symbols";

/** The weight for an `Icon`: on iOS, the SF Symbol weight as given (Android: symbol-weight.android.ts). */
export const symbolWeight = (weight?: SymbolWeight): SymbolViewProps["weight"] => weight;
