let currentTargetPed = null; 
let isRecording = false;
SetNuiFocus(false, false);

// --- HELPERS ---
async function LoadAnimDict(dict) {
    RequestAnimDict(dict);
    while (!HasAnimDictLoaded(dict)) {
        await new Promise(r => setTimeout(r, 10));
    }
}

function DrawText3D(x, y, z, text) {
    const onScreen = World3dToScreen2d(x, y, z);
    if (onScreen) {
        SetTextScale(0.35, 0.35);
        SetTextFont(4);
        SetTextProportional(1);
        SetTextColour(255, 255, 255, 215);
        SetTextEntry("STRING");
        SetTextCentre(1);
        AddTextComponentString(text);
        DrawText(onScreen[1], onScreen[2]);
    }
}

// --- CORE: PHYSICAL REACTIONS ---
async function PerformNPCAction(ped, actionCode, targetPed) {
    if (!ped || !DoesEntityExist(ped)) return;
    
    // If no target is provided, use the local player (fallback)
    const player = targetPed || PlayerPedId();
    

    // Basic reset
    ClearPedTasks(ped);

    console.log(`Executing Action: ${actionCode}`);

    if (actionCode === "FIGHT") {
        SetPedRelationshipGroupHash(ped, GetHashKey("HATES_PLAYER"));
        TaskCombatPed(ped, player, 0, 16);
        emit('chat:addMessage', { args: [`^1NPC: ^0Attacked you!`] });

    } else if (actionCode === "FLEE") {
        TaskSmartFleePed(ped, player, 100.0, -1, false, false);
        emit('chat:addMessage', { args: [`^1NPC: ^0Fled!`] });

    } else if (actionCode === "SURRENDER") {
        await LoadAnimDict("random@arrests");
        TaskPlayAnim(ped, "random@arrests", "idle_2_hands_up", 8.0, 1.0, -1, 2, 0, 0, 0, 0);
        emit('chat:addMessage', { args: [`^2NPC: ^0Surrendered.`] });

    } else if (actionCode === "FOLLOW") {
        // Make the NPC follow the player (offset -1m behind)
        TaskFollowToOffsetOfEntity(ped, player, 0.0, -1.0, 0.0, 2.0, -1, 2.0, true);
        SetPedKeepTask(ped, true); // Ensure it doesn't stop abruptly
        emit('chat:addMessage', { args: [`^2NPC: ^0Following you.`] });

    } else if (actionCode === "DEFEND") {
        // Add the NPC to the Player's Group (Native Group Logic)
        const playerGroup = GetPedGroupIndex(player);
        SetPedAsGroupMember(ped, playerGroup);
        
        // Give a weapon to the NPC if civilian and unarmed (Optional, fun)
        if (!IsPedArmed(ped, 7)) {
            GiveWeaponToPed(ped, GetHashKey("WEAPON_BAT"), 1, false, true);
        }
        
        // Set to fight
        SetPedCombatAbility(ped, 100); // Max ability
        SetPedCombatRange(ped, 2);
        
        emit('chat:addMessage', { args: [`^2NPC: ^0Now your bodyguard!`] });
    }
    
    // Social actions (without severe movement lock)
    if (["NONE", "LAUGH", "ANGRY"].includes(actionCode)) {
        TaskTurnPedToFaceEntity(ped, player, 2000);
        
        if (actionCode === "ANGRY") {
            await LoadAnimDict("misscarsteal4@actor");
            TaskPlayAnim(ped, "misscarsteal4@actor", "actor_berating_loop", 8.0, -8, -1, 49, 0, 0, 0, 0);
        }
        if (actionCode === "LAUGH") {
             await LoadAnimDict("anim@arena@celeb@flat@solo@no_props@");
             TaskPlayAnim(ped, "anim@arena@celeb@flat@solo@no_props@", "taunt_e_player_b", 8.0, -8, 3000, 49, 0, 0, 0, 0);
        }
    }
}

// 1. Identify Current Action
function getPedContext(ped) {
    let context = "Idle, just existing";
    
    if (IsPedInAnyVehicle(ped, false)) {
        context = "Driving a vehicle or seated in it";
    } else if (IsPedRunning(ped) || IsPedSprinting(ped)) {
        context = "Running, probably in a hurry";
    } else if (IsPedWalking(ped)) {
        context = "Walking casually";
    } else if (IsPedInMeleeCombat(ped) || IsPedShooting(ped)) {
        context = "In combat, fighting or shooting";
    } else if (IsPedFleeing(ped)) {
        context = "Afraid, fleeing danger";
    } else if (IsPedUsingAnyScenario(ped)) {
        context = "Performing a leisure/work activity";
    }

    return context;
}

// 2. Identify "Profession/Role" (New!)
function getPedRole(ped) {
    const type = GetPedType(ped);
    
    // Approximate list of GTA V Types
    // 6=Cop, 27=SWAT, 29=Army
    if (type === 6 || type === 27 || type === 29) return "Police / Authority";
    
    // 20=Medic
    if (type === 20) return "Paramedic";
    
    // 21=Fireman
    if (type === 21) return "Firefighter";
    
    // 28=Gangster (Usually), but may vary.
    // Assume Civilian by default; AI infers the rest from dialogue.
    return "Civilian"; 
}

function getEnvironmentInfo() {
    const playerPed = PlayerPedId();
    const coords = GetEntityCoords(playerPed);
    
    // Location
    const zoneName = GetLabelText(GetNameOfZone(coords[0], coords[1], coords[2]));
    const [streetHash] = GetStreetNameAtCoord(coords[0], coords[1], coords[2]);
    const streetName = GetStreetNameFromHashKey(streetHash);
    
    // Time
    const hour = GetClockHours();
    const minute = GetClockMinutes();
    const timeStr = `${hour}:${minute < 10 ? '0' + minute : minute}`;
    
    // Status
    const health = GetEntityHealth(playerPed);
    const maxHealth = GetEntityMaxHealth(playerPed);
    const isInjured = health < (maxHealth - 20);
    const wantedLevel = GetPlayerWantedLevel(PlayerId());
    
    let weapon = "Unarmed";
    const [, weaponHash] = GetCurrentPedWeapon(playerPed, true);
    if (weaponHash && weaponHash !== -1553120962) { // Unarmed
        weapon = "Armed";
    }
    
    let vehicleStatus = "On foot";
    if (IsPedInAnyVehicle(playerPed, false)) {
        const veh = GetVehiclePedIsIn(playerPed, false);
        const model = GetEntityModel(veh);
        vehicleStatus = GetLabelText(GetDisplayNameFromVehicleModel(model));
    }

    return {
        location: `${zoneName}, ${streetName}`,
        time: timeStr,
        weather: (hour >= 6 && hour < 20) ? "Day" : "Night",
        status: {
            injured: isInjured ? "Yes" : "No",
            wanted: wantedLevel > 0 ? `Wanted (Level ${wantedLevel})` : "Clear",
            weapon: weapon,
            vehicle: vehicleStatus
        }
    };
}

// --- NPC SEARCH (200ms loop) ---
setTick(async () => {
    const playerPed = PlayerPedId();
    const pCoords = GetEntityCoords(playerPed);
    const peds = GetGamePool('CPed'); 

    let closestPed = null;
    let closestDist = Config.InteractDist;

    for (const ped of peds) {
        if (ped === playerPed) continue;          
        if (IsPedAPlayer(ped)) continue;          
        if (IsPedDeadOrDying(ped, true)) continue;

        const pedCoords = GetEntityCoords(ped);
        const dist = GetDistanceBetweenCoords(pCoords[0], pCoords[1], pCoords[2], pedCoords[0], pedCoords[1], pedCoords[2], true);

        if (dist < closestDist) {
            closestPed = ped;
            closestDist = dist;
        }
    }
    currentTargetPed = closestPed;
    await new Promise(r => setTimeout(r, 100));
});


// --- INTERACTION (Fast tick) ---
setTick(() => {
    if (currentTargetPed && DoesEntityExist(currentTargetPed)) {
        
        const headCoords = GetPedBoneCoords(currentTargetPed, 31086, 0.0, 0.0, 0.0);
        
        if (isRecording) {
            DrawText3D(headCoords[0], headCoords[1], headCoords[2] + 0.5, "~r~[Recording] ~w~...");
        } else {
            // Show if Civilian, Police, etc. in the text for awareness
            const roleDebug = getPedRole(currentTargetPed); 
            DrawText3D(headCoords[0], headCoords[1], headCoords[2] + 0.5, `~g~[N] Speak (${roleDebug})`);
        }

        if (IsControlJustPressed(0, 249)) { 
            TaskTurnPedToFaceEntity(PlayerPedId(), currentTargetPed, 1000);
            isRecording = true;
            SendNUIMessage({ action: 'start_record' });
        }
        
        if (IsControlJustReleased(0, 249)) { 
            if (isRecording) {
                isRecording = false;
                SendNUIMessage({ action: 'stop_record' });
                emit('chat:addMessage', { args: [`^3Sending audio...`] });
                PlayFacialAnim(currentTargetPed, "mood_inquisitive_1", "facials@gen_male@variations@normal");
            }
        }
    }
});


// --- NUI HANDLERS ---

RegisterNuiCallbackType('audio_start');
on('__cfx_nui:audio_start', async (data, cb) => {
    if (currentTargetPed && DoesEntityExist(currentTargetPed)) {
        await LoadAnimDict("mp_facial");
        PlayFacialAnim(currentTargetPed, "mic_chatter", "mp_facial");
        
        if (!IsPedInAnyVehicle(currentTargetPed, true) && !IsPedRunning(currentTargetPed)) {
             LoadAnimDict("misscarsteal4@actor");
             TaskPlayAnim(currentTargetPed, "misscarsteal4@actor", "actor_berating_loop", 8.0, -8, -1, 49, 0, 0, 0, 0);
        }
    }
    cb({});
});

RegisterNuiCallbackType('audio_ended');
on('__cfx_nui:audio_ended', async (data, cb) => {
    if (currentTargetPed && DoesEntityExist(currentTargetPed)) {
        await LoadAnimDict("facials@gen_male@variations@normal");
        PlayFacialAnim(currentTargetPed, "mood_normal_1", "facials@gen_male@variations@normal");
        StopAnimTask(currentTargetPed, "misscarsteal4@actor", "actor_berating_loop", 3.0);
    }
    cb({});
});

RegisterNuiCallbackType('process_audio');
on('__cfx_nui:process_audio', (data, cb) => {
    
    let npcData = {
        gender: 'male',
        action: 'standing',
        role: 'unknown',
        netId: 1234
    };

    if (currentTargetPed && DoesEntityExist(currentTargetPed)) {
        const isMale = IsPedMale(currentTargetPed);
        const contextStr = getPedContext(currentTargetPed);
        const roleStr = getPedRole(currentTargetPed); // <--- GETS THE MODEL/TYPE
        const pedId = ObjToNet(currentTargetPed); 
        const envInfo = getEnvironmentInfo();

        npcData = {
            gender: isMale ? 'male' : 'female',
            action: contextStr,
            role: roleStr,
            netId: pedId,
            env: envInfo
        };
    }

    emitNet('ai_npc:handle_voice_request', data.audio, npcData, data.durationMs);
    cb({});
});

let audioSpatialTicker = null;

// --- SERVER RESPONSE ---
onNet('ai_npc:play_audio_response', (base64Audio, textLog, actionCode, npcNetId, interactorServerId) => {
    // Try to find the NPC by NetID
    let ped = null;
    if (npcNetId) {
        if (NetworkDoesEntityExistWithNetworkId(npcNetId)) {
            ped = NetworkGetEntityFromNetworkId(npcNetId);
        }
    }
    
    // If not found by NetID, try currentTargetPed (fallback)
    if (!ped && currentTargetPed) ped = currentTargetPed;

    // If still not found, abort
    if (!ped || !DoesEntityExist(ped)) return;

    SendNUIMessage({ action: 'play_audio', audioData: base64Audio });
    
    // Start spatial audio loop
    if (audioSpatialTicker) clearTick(audioSpatialTicker);
    audioSpatialTicker = setTick(() => {
        if (!DoesEntityExist(ped)) {
             clearTick(audioSpatialTicker);
             audioSpatialTicker = null;
             return;
        }
        const npcCoords = GetEntityCoords(ped);
        const camCoords = GetGameplayCamCoord();
        const camRot = GetGameplayCamRot(2);
        
        SendNUIMessage({
            action: 'update_spatial',
            npc: npcCoords,
            cam: camCoords,
            camRot: camRot
        });
    });
    emit('chat:addMessage', { args: [`^2NPC:^0 ${textLog}`] });

    let targetPed = PlayerPedId();
    let amITheInteractor = true;
    if (interactorServerId) {
        const myServerId = GetPlayerServerId(PlayerId());
        amITheInteractor = (myServerId === interactorServerId);
        const targetPlayer = GetPlayerFromServerId(interactorServerId);
        if (targetPlayer !== -1) {
            targetPed = GetPlayerPed(targetPlayer);
        }
    }
    if (amITheInteractor) {
        PerformNPCAction(ped, actionCode, targetPed);
    }
});
