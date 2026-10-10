import { useNavigate, useRouterState } from '@tanstack/react-router'
import clsx from 'clsx'
import IconButton from 'components/gsuite-components/icon-button'
import { Event } from 'components/Tracking'
import { useIsDesktop } from 'lib/hooks/useMediaQuery'
import { useFileTree } from 'lib/query/files-queries'
import { normalizeSearchQueryParam } from 'lib/search/search-helper'
import ArrowLeftIcon from 'mdi-react/ArrowLeftIcon'
import CloseIcon from 'mdi-react/CloseIcon'
import SearchIcon from 'mdi-react/MagnifyIcon'
import { type FC, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Button } from 'react-aria-components'
import SearchAutocomplete, {
    filterSearchAutocompleteFiles,
} from './search-autocomplete'
import { type SearchSlot, useSearchUI } from './search-ui-context'

export type SearchProps = {
    clearSearch: () => void
    submit: () => void
    className?: string
    /** Which search chrome this instance is. Only the active slot handles `/`. */
    slot?: SearchSlot
}

export const Search: FC<SearchProps> = ({
    clearSearch,
    submit,
    className,
    slot = 'header',
}) => {
    const navigate = useNavigate()
    const pathname = useRouterState({ select: (s) => s.location.pathname })
    const routeQ = useRouterState({
        select: (s) => {
            const params = new URLSearchParams(s.location.searchStr)
            return normalizeSearchQueryParam(params.get('q') ?? '')
        },
    })
    const isDesktop = useIsDesktop()
    const { data: initialFiles = [] } = useFileTree()
    const {
        searchValue,
        setSearchValue,
        isSearchFieldActive,
        setIsSearchFieldActive,
        activeSearchSlot,
    } = useSearchUI()
    const [showSearch, setShowSearch] = useState(false)
    const [selectedRow, setSelectedRow] = useState<number | null>(null)
    const [submitSelected, setSubmitSelected] = useState(false)
    const filteredFiles = useMemo(
        () => filterSearchAutocompleteFiles(initialFiles, searchValue),
        [initialFiles, searchValue],
    )

    const inputRef = useRef<HTMLInputElement>(null)

    useEffect(() => {
        if (pathname === '/search') {
            setSearchValue(routeQ)
        }
    }, [pathname, routeQ, setSearchValue])

    const clearSearchOnPage = useCallback(() => {
        clearSearch()
        if (pathname === '/search') {
            void navigate({ to: '/search', search: { q: '' } })
        }
    }, [clearSearch, navigate, pathname])

    const activateSearch = useCallback(
        (kind: string) => {
            setIsSearchFieldActive(true)
            setShowSearch(true)
            setTimeout(() => {
                inputRef.current?.focus()
            }, 100)
            Event('Search', 'Activate search', kind)
        },
        [setIsSearchFieldActive],
    )

    useEffect(() => {
        if (!isSearchFieldActive) setSelectedRow(null)
    }, [isSearchFieldActive])

    useEffect(() => {
        if (slot !== activeSearchSlot) return

        function onKeyDown(ev: KeyboardEvent) {
            if (ev.key === '/' && !isSearchFieldActive) {
                ev.stopPropagation()
                ev.preventDefault()
                activateSearch('keydown /')
                inputRef.current?.focus()
            }
        }
        window.addEventListener('keydown', onKeyDown)

        return function cleanup() {
            window.removeEventListener('keydown', onKeyDown)
        }
    }, [activateSearch, activeSearchSlot, isSearchFieldActive, slot])

    if (!isDesktop && !showSearch) {
        return (
            <Button
                aria-label="Open search"
                className={clsx(
                    'bg-search-bg font-normal rounded-full text-base text-search-placeholder w-full h-13',
                    className,
                )}
                onPress={() => activateSearch('click')}
            >
                <div className="translate-y-[2px]">Search in Fulcrum</div>
            </Button>
        )
    }

    const desktopSearchActive = isDesktop && isSearchFieldActive

    return (
        <div
            id="search-container"
            className={clsx(
                'flex flex-1',
                desktopSearchActive
                    ? 'lg:relative lg:flex-col lg:w-full lg:max-w-[832px] '
                    : 'absolute left-0 w-full z-20 bg-surface-container lg:relative lg:h-12 lg:w-full lg:max-w-[832px] lg:items-center lg:rounded-full lg:bg-search-bg lg:px-2',
                className,
            )}
        >
            <div className="flex w-14 flex-col px-[5px] pt-px lg:hidden">
                <IconButton
                    ariaLabel="Clear search"
                    className=""
                    onClick={() => {
                        setSearchValue('')
                        setShowSearch(false)
                    }}
                >
                    <ArrowLeftIcon />
                </IconButton>
            </div>
            <div
                className={clsx(
                    'flex flex-1 items-center',
                    desktopSearchActive &&
                    'lg:gap-3 lg:px-2 lg:py-3 lg:border lg:border-b-0 lg:border-edge-strong lg:rounded-t-3xl lg:shadow-md lg:bg-surface-paper',
                )}
            >
                <IconButton
                    ariaLabel="Clear search"
                    className="hidden lg:flex"
                    onClick={() => {
                        submitSearch('click')
                    }}
                >
                    <SearchIcon
                        aria-hidden
                        className="hidden shrink-0 text-search-placeholder lg:block"
                    />
                </IconButton>
                <input
                    autoComplete="off"
                    name="search-input"
                    aria-label="Search in Fulcrum"
                    placeholder="Search in Fulcrum"
                    className={clsx(
                        'w-full flex-1 border-0 bg-transparent p-0 font-inherit placeholder-search-placeholder text-base text-fg-default outline-none pt-2.5 lg:pt-0',
                    )}
                    onClick={() => activateSearch('click')}
                    onFocus={() => activateSearch('focus')}
                    onBlur={(event) => {
                        const next = event.relatedTarget
                        if (
                            next instanceof HTMLInputElement &&
                            next.name === 'search-input'
                        ) {
                            return
                        }
                        setTimeout(() => {
                            const active = document.activeElement
                            if (
                                active instanceof HTMLInputElement &&
                                active.name === 'search-input'
                            ) {
                                return
                            }
                            setIsSearchFieldActive(false)
                        }, 100)
                    }}
                    onChange={(ev) => {
                        setSearchValue(ev.target.value)
                        setSelectedRow(null)
                    }}
                    onKeyDown={(ev) => {
                        const border = Math.min(6, filteredFiles.length - 1)
                        if (ev.key === 'Enter') {
                            ev.preventDefault()
                            if (selectedRow === null) {
                                submitSearch('keydown Enter')
                            } else {
                                setSubmitSelected(true)
                            }
                        } else if (ev.key === 'Escape') {
                            ev.preventDefault()
                            clearSearchOnPage()
                            setShowSearch(false)
                        } else if (ev.key === 'ArrowDown') {
                            ev.preventDefault()
                            if (filteredFiles.length < 1) {
                                setSelectedRow(null)
                            } else if (selectedRow === null) {
                                setSelectedRow(0)
                            } else if (selectedRow === border) {
                                setSelectedRow(null)
                            } else {
                                setSelectedRow(selectedRow + 1)
                            }
                        } else if (ev.key === 'ArrowUp') {
                            ev.preventDefault()
                            if (filteredFiles.length < 1) {
                                setSelectedRow(null)
                            } else if (selectedRow === null) {
                                setSelectedRow(border)
                            } else if (selectedRow === 0) {
                                setSelectedRow(null)
                            } else {
                                setSelectedRow(selectedRow - 1)
                            }
                        } else if (isSearchFieldActive) {
                            ev.stopPropagation()
                        }
                    }}
                    readOnly={!isDesktop && !isSearchFieldActive}
                    ref={inputRef}
                    value={searchValue}
                />
                {desktopSearchActive && searchValue ? (
                    <IconButton
                        ariaLabel="Clear search"
                        className="hidden lg:flex"
                        onClick={() => {
                            clearSearchOnPage()
                            setSearchValue('')
                            inputRef.current?.focus()
                        }}
                    >
                        <CloseIcon />
                    </IconButton>
                ) : null}
            </div>
            <div className="flex w-[49px] flex-col items-center lg:hidden">
                {searchValue ? (
                    <IconButton
                        ariaLabel="Clear search"
                        onClick={() =>
                            setTimeout(() => {
                                clearSearchOnPage()
                                setSearchValue('')
                                inputRef.current?.focus()
                            }, 100)
                        }
                    >
                        <CloseIcon />
                    </IconButton>
                ) : null}
            </div>
            {!isDesktop && isSearchFieldActive ? (
                <div
                    className={clsx(
                        'pointer-events-none absolute top-14 left-0 h-[calc(100dvh-56px)] w-screen bg-surface',
                    )}
                />
            ) : null}
            {isSearchFieldActive ? (
                <SearchAutocomplete
                    clearSearch={clearSearch}
                    filteredFiles={filteredFiles}
                    onSubmitSearch={() => submitSearch('footer')}
                    searchValue={searchValue}
                    selectedRow={selectedRow}
                    setSubmitSelected={setSubmitSelected}
                    submitSelected={submitSelected}
                />
            ) : null}
        </div>
    )

    function submitSearch(kind: string) {
        submit()
        Event('Search', 'Submit search', kind)
    }
}

export default Search
