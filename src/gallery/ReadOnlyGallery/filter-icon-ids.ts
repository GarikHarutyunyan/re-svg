const recentLimit = 35;

export const filterIconIds = (ids: readonly string[], query: string, isCompact = false): string[] => {
    const needle = query.trim().toLowerCase();

    if (!needle && isCompact) {
        return ids.slice(0, recentLimit);
    }

    return ids.filter(id => { return id.toLowerCase().includes(needle); });
};
