export const filterIconIds = (ids: readonly string[], query: string): string[] => {
    const needle = query.trim().toLowerCase();

    return ids.filter(id => { return id.toLowerCase().includes(needle); });
};
