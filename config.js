// Simple configuration
const Config = {
    // Maximum distance to find and talk to an NPC
    InteractDist: 2.0, // Pretty close to avoid selecting the wrong pedestrian

    // AI configuration (Still a single "soul" for now)
    AIName: 'Citizen',
    DebugCoords: false // If you want to see the debug line
};

if (typeof module !== 'undefined') {
    module.exports = Config;
}
