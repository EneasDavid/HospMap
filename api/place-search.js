export default async function handler(request, response) {
    if (request.method !== "GET") {
        response.setHeader("Allow", "GET");
        return response.status(405).json({ error: "Method not allowed" });
    }
    const query = String(request.query?.q || "").trim();
    if (query.length < 2) {
        return response.status(400).json({ error: "Search query is required" });
    }
    try {
        const params = new URLSearchParams({
            q: query,
            format: "jsonv2",
            addressdetails: "1",
            limit: "5",
        });
        const result = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
            headers: {
                Accept: "application/json",
                "User-Agent": "HospMap/1.0",
            },
        });
        if (!result.ok)
            throw new Error("Place search failed");
        const places = (await result.json())
            .map((place) => ({
            label: place.display_name,
            lat: Number(place.lat),
            lng: Number(place.lon),
        }))
            .filter((place) => Number.isFinite(place.lat) && Number.isFinite(place.lng));
        return response.status(200).json({ places });
    }
    catch (error) {
        console.error("place-search-error", error);
        return response.status(200).json({ places: [] });
    }
}
