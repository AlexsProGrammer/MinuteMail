#!/bin/bash
# Frees the ports of the development servers (client 3000, API 3010).

PORTS=(3000 3010)

for PORT in "${PORTS[@]}"
do
    # Only processes that listen on the port, not the ones connected to it
    PIDS=$(lsof -t -iTCP:"$PORT" -sTCP:LISTEN)

    if [ -z "$PIDS" ]; then
        echo "Port $PORT is free."
        continue
    fi

    echo "Port $PORT is in use by:"
    ps -o pid=,user=,args= -p "$(echo $PIDS | tr ' ' ',')"
    read -r -p "Stop it? [y/N] " answer
    [[ $answer == [yY] ]] || continue

    kill $PIDS
    sleep 2
    if [ -n "$(lsof -t -iTCP:"$PORT" -sTCP:LISTEN)" ]; then
        read -r -p "Port $PORT is still in use. Force it with kill -9? [y/N] " answer
        [[ $answer == [yY] ]] && kill -9 $PIDS
    fi
done
