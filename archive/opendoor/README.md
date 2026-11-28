# OpenDoor archive

This directory preserves documentation, data metadata, evaluation fixtures, GitHub templates, and pipeline modules from the earlier OpenDoor project.

The workspace now targets YouShop Creator Match, which matches public creator profiles to synthetic campaign data. OpenDoor instead analyzed open-source repositories and produced a different data contract (`projects.json`). Its documents and collector/build scripts therefore do not belong in the active YouShop documentation or CI. They were moved here to preserve the work without letting the old pipeline run as if it built the YouShop app.

The archived material is historical and is not imported by the active Next.js app. The YouShop data generator remains at `pipeline/generate_creators.py`.
