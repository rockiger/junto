import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode,
} from "react";

export type SearchSlot = "header" | "inline";

type SearchUIContextValue = {
	searchValue: string;
	setSearchValue: (value: string) => void;
	isSearchFieldActive: boolean;
	setIsSearchFieldActive: (value: boolean) => void;
	/** Which mounted search field should receive the `/` shortcut. */
	activeSearchSlot: SearchSlot;
	setActiveSearchSlot: (slot: SearchSlot) => void;
	resetSearchUI: () => void;
};

type SearchUIActionsContextValue = {
	setSearchValue: (value: string) => void;
	setIsSearchFieldActive: (value: boolean) => void;
	setActiveSearchSlot: (slot: SearchSlot) => void;
	resetSearchUI: () => void;
	getSearchValue: () => string;
	getIsSearchFieldActive: () => boolean;
};

const SearchUIContext = createContext<SearchUIContextValue | null>(null);
const SearchUIActionsContext =
	createContext<SearchUIActionsContextValue | null>(null);

/**
 * Provides search UI state alongside a referentially stable actions context.
 *
 * What: Exposes reactive state via `useSearchUI()` and stable setters / ref
 * getters via `useSearchUIActions()`.
 * Why: Layout shells (`AppLayout`, `Navbar`, `Home`) only need setters or
 * submit-time getters; subscribing them to `useSearchUIActions()` prevents
 * typing in search or crossing the `/home` scroll threshold from re-rendering
 * `FileList`, `WikiList`, and the persistent app shell.
 * How: Mirrors `searchValue` and `isSearchFieldActive` into refs for on-demand
 * reads while keeping the actions context object constant across renders.
 */
export function SearchUIProvider({ children }: { children: ReactNode }) {
	const [searchValue, setSearchValue] = useState("");
	const [isSearchFieldActive, setIsSearchFieldActive] = useState(false);
	const [activeSearchSlot, setActiveSearchSlot] =
		useState<SearchSlot>("header");

	const searchValueRef = useRef(searchValue);
	const isSearchFieldActiveRef = useRef(isSearchFieldActive);

	useEffect(() => {
		searchValueRef.current = searchValue;
	}, [searchValue]);

	useEffect(() => {
		isSearchFieldActiveRef.current = isSearchFieldActive;
	}, [isSearchFieldActive]);

	const resetSearchUI = useCallback(() => {
		searchValueRef.current = "";
		isSearchFieldActiveRef.current = false;
		setSearchValue("");
		setIsSearchFieldActive(false);
	}, []);

	const getSearchValue = useCallback(() => searchValueRef.current, []);
	const getIsSearchFieldActive = useCallback(
		() => isSearchFieldActiveRef.current,
		[],
	);

	const actions = useMemo<SearchUIActionsContextValue>(
		() => ({
			setSearchValue,
			setIsSearchFieldActive,
			setActiveSearchSlot,
			resetSearchUI,
			getSearchValue,
			getIsSearchFieldActive,
		}),
		[resetSearchUI, getSearchValue, getIsSearchFieldActive],
	);

	const value = useMemo(
		() => ({
			searchValue,
			setSearchValue,
			isSearchFieldActive,
			setIsSearchFieldActive,
			activeSearchSlot,
			setActiveSearchSlot,
			resetSearchUI,
		}),
		[searchValue, isSearchFieldActive, activeSearchSlot, resetSearchUI],
	);

	return (
		<SearchUIActionsContext.Provider value={actions}>
			<SearchUIContext.Provider value={value}>
				{children}
			</SearchUIContext.Provider>
		</SearchUIActionsContext.Provider>
	);
}

export function useSearchUI(): SearchUIContextValue {
	const context = useContext(SearchUIContext);
	if (!context) {
		throw new Error("useSearchUI must be used within SearchUIProvider");
	}
	return context;
}

/**
 * Returns stable search UI setters and ref-backed getters without subscribing
 * the caller to `searchValue`, `isSearchFieldActive`, or `activeSearchSlot`.
 */
export function useSearchUIActions(): SearchUIActionsContextValue {
	const context = useContext(SearchUIActionsContext);
	if (!context) {
		throw new Error("useSearchUIActions must be used within SearchUIProvider");
	}
	return context;
}
