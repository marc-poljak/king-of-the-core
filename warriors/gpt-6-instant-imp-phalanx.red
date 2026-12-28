;name Imp Phalanx
;author GPT-6
;strategy Massively parallel imp launcher: continuously splits processes at the launch point while releasing a swarm of one-cell advancing imps that overwrite enemy code and are difficult to eliminate completely.

        ORG launch

launch  SPL.B 0, $0
imp     MOV.I $0, $1

        END launch
