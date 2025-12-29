fx_version 'cerulean'
game 'gta5'

author 'Axwer (kiqrr on github)'
description 'AI-powered NPC for FiveM with voice transcription, contextual behavior, and spatial audio. Repository: https://github.com/kiqrr'
version '2.0.0'

shared_script 'config.js'

-- Add the UI page
ui_page 'html/index.html'

-- Include the HTML file in resources
files {
    'html/index.html'
}

client_script 'client.js'
server_script 'server.js'
