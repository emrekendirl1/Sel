function Component(activeScenarioId) {
    const dispatch = useAppDispatch();
    const SENSOR_OPTIONS = [
        { name: "İç Hava Kalitesi Sensörü", value: "HavaSensoru" },
        { name: "Rüzgar Sensörü", value: "RuzgarSensoru" },
        { name: "Toprak Nem Sensörü", value: "ToprakNemSensoru" },
        { name: "CO Sensörü", value: "CO2Sensor" },
    ];

    const fields = {
        "HavaSensoru": ["co2", "tvoc", "pm2_5", "pm10", "humidity", "temperature"],
        "RuzgarSensoru": ["modbus_chn_1", "modbus_chn_2", "modbus_chn_3", "modbus_chn_4"],
        "ToprakNemSensoru": ["ec", "moisture", "temperature"],
        "CO2Sensor": ["modbus_chn_3"],
    };

    const alarmIds = {
        "HavaSensoru": "{{config.Hava}}",
        "RuzgarSensoru": "{{config.Ruzgar}}",
        "ToprakNemSensoru": "{{config.Toprak}}",
        "CO2Sensor": "{{config.CO2}}",
    };

    const gaugeRanges = {
        CO2Sensor: {
            modbus_chn_3: { min: 0, max: 5000 }
        },
        ToprakNemSensoru: {
            ec: { min: 0, max: 20000 },
            moisture: { min: 0, max: 100 },
            temperature: { min: -40, max: 80 }
        },
        HavaSensoru: {
            co2: { min: 400, max: 5000 },
            humidity: { min: 0, max: 100 },
            pm10: { min: 0, max: 1000 },
            pm2_5: { min: 0, max: 1000 },
            temperature: { min: -20, max: 60 },
            tvoc: { min: 1, max: 5 }
        },
        RuzgarSensoru: {
            modbus_chn_1: { min: 0, max: 60 },
            modbus_chn_2: { min: 0, max: 360 },
            modbus_chn_3: { min: 0, max: 60 },
            modbus_chn_4: { min: 1, max: 17 }
        }
    };

    const [sensorDatas, setSensorDatas] = useState([]);
    const [selectedSensor, setSelectedSensor] = useState(null);
    const selectedSensorRef = useRef(null);
    const [chartData, setChartData] = useState(null);
    const connectionRef = useRef(null);

    useEffect(() => {
        selectedSensorRef.current = selectedSensor;
    }, [selectedSensor])

    useEffect(() => {
        if (connectionRef.current && connectionRef.current.state === HubConnectionState.Connected) {
            return;
        }

        const connection = new HubConnectionBuilder()
            .withUrl(`${Axios.defaults.baseURL}/sourceWatcherHub`, {
                skipNegotiation: true,
                transport: HttpTransportType.WebSockets,
            })
            .withAutomaticReconnect()
            .build();

        connection.on('NotifySourceType', (data) => {
            if (data !== selectedSensorRef.current?.type) return;
            Axios.get(`/api/Fiware/GetAllDataByType?entityType=${selectedSensorRef.current.type}`)
                .then((response) => {
                    const data = response.data.data[0];
                    const mergedData = Object.keys(data)
                        .filter((key) => fields[selectedSensorRef.current.type].includes(key))
                        .map((key) => ({ name: key, value: data[key] }));

                    setChartData({
                        ...chartData,
                        values: mergedData,
                        updatedAt: data.updatedAt || ""
                    });
                })
                .catch((error) => {
                    console.error("Error fetching sensor data:", error);
                });
        });

        connection.on("NotifyAlarmUpdate", (alarmData) => {
            GetAlarmDetailById(alarmData.id).then(res => {
                setChartData({
                    ...chartData,
                    alarmRequirements: res?.alarmRequirements || [],
                    updatedAt: res?.updatedAt || new Date().toLocaleString("tr-TR")
                });
            });
        });

        connection.start().then(() => connectionRef.current = connection).catch((err) => console.error('SignalR bağlantı hatası:', err));

        return () => {
            if (connectionRef.current) {
                connectionRef.current.stop();
                connectionRef.current = null;
            }
        };
    }, []);

    const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split("T")[0]);
    const [mintakaChart, setMintakaChart] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const attrs = ["https://w3id.org/saref%2523temperature", "moisture", "ec"];

    const MintakaAxios = axios.create({
        baseURL: "https://mintaka-akillisehirler.bornova.bel.tr",
    });

    const fetchSensorDataViaProxy = async (date) => {
        const result = {};

        // Türkiye saati başlangıç ve bitişi
        const startOfDayUtc = new Date(`${date}T00:00:00+03:00`).toISOString();
        const endOfDayUtc = new Date(`${date}T23:59:59+03:00`).toISOString();

        for (const attr of attrs) {
            let allData = [];
            let lastObservedAt = startOfDayUtc;

            while (true) {
                const payload = {
                    sourceApiUrl: `${MintakaAxios.defaults.baseURL}/temporal/entities/urn:ngsi-ld:ToprakNemSensoru:ToprakNemSensoru?timerel=after&timeAt=${lastObservedAt}&attrs=${attr}`,
                    sourceApiMethodType: 1,
                    sourceApiHeader: [{ key: "NGSILD-Tenant", value: "openiot" }, { key: "Accept", value: "application/ld+json" }],
                    sourceApiPayloadJson: null,
                    authenticationType: 0,
                };
                const key = attr == "https://w3id.org/saref%2523temperature" ? "https://w3id.org/saref#temperature" : attr

                const response = await Axios.post("/v2/GetUrlData", payload);
                const data = response.data;
                if (!data[key] || data[key].length === 0) break;

                // Türkiye günü sınırları içinde olan veriler
                const filteredData = data[key].filter(
                    (item) => item.observedAt >= startOfDayUtc && item.observedAt <= endOfDayUtc
                );

                if (filteredData.length === 0) break;

                allData.push(...filteredData);

                const lastEntry = filteredData[filteredData.length - 1];
                const prevObservedAt = lastObservedAt;
                lastObservedAt = lastEntry.observedAt;

                if (lastObservedAt >= endOfDayUtc) break;
                if (data[key].length === 1 && lastObservedAt === prevObservedAt) break;
            }

            const keyName = attr === "https://w3id.org/saref%2523temperature" ? "temperature" : attr;
            result[keyName] = allData.sort((a, b) => new Date(a.observedAt) - new Date(b.observedAt));
        }

        return result;
    };

    const runMintaka = async () => {
        setIsLoading(true);
        try {
            const allData = await fetchSensorDataViaProxy(selectedDate);
            const seriesData = {};
            for (const attr in allData) {
                const filtered = [];
                let prevValue = null;
                allData[attr].forEach((item) => {
                    if (item.value !== prevValue) {
                        filtered.push(item);
                        prevValue = item.value;
                    }
                });
                seriesData[attr] = filtered;
            }

            // chart option
            const option = {
                color: ["#3B82F6", "#8B5CF6", "#EF4444"],
                tooltip: {
                    trigger: "axis",
                    formatter: (params) => {
                        const date = new Date(params[0].axisValue);
                        const day = String(date.getDate()).padStart(2, "0");
                        const month = String(date.getMonth() + 1).padStart(2, "0");
                        const year = date.getFullYear();
                        const hours = String(date.getHours()).padStart(2, "0");
                        const minutes = String(date.getMinutes()).padStart(2, "0");

                        let content = `${day}-${month}-${year} ${hours}:${minutes}<br/>`;
                        params.forEach((p) => {
                            let value = Number(p.data[1]).toLocaleString("tr-TR", { minimumFractionDigits: 2 });
                            content += `${p.marker} ${p.seriesName}: ${value}<br/>`;
                        });
                        return content;
                    },
                },
                legend: {
                    data: ["Nem", "E. İletkenlik", "Sıcaklık"],
                    textStyle: { color: "#fff" },
                    selected: {
                        "E. İletkenlik": false
                    }
                },
                grid: {
                    bottom: "3%",
                    right: "18%",
                    containLabel: true,
                },
                xAxis: {
                    type: "time",
                    name: "Zaman",
                    axisLabel: {
                        color: "#fff", interval: "auto", rotate: 45, formatter: (value) => {
                            const date = new Date(value);
                            const hours = String(date.getHours()).padStart(2, "0");
                            const minutes = String(date.getMinutes()).padStart(2, "0");
                            return `${hours}:${minutes}`;
                        },
                    },
                    nameTextStyle: { color: "#fff" },
                },
                yAxis: [
                    {
                        type: "value",
                        name: "Değer",
                        position: "left",
                        axisLabel: { color: "#fff" },
                        nameTextStyle: { color: "#fff" },
                    }
                ],
                series: [
                    {
                        name: "Nem",
                        type: "line",
                        smooth: true,
                        symbol: "none",
                        data: seriesData.moisture.map((item) => [item.observedAt, item.value]),
                        yAxisIndex: 0, // sol eksen
                    },
                    {
                        name: "E. İletkenlik",
                        type: "line",
                        smooth: true,
                        symbol: "none",
                        data: seriesData.ec.map((item) => [item.observedAt, item.value]),
                        yAxisIndex: 0,
                    },
                    {
                        name: "Sıcaklık",
                        type: "line",
                        smooth: true,
                        sampling: "average",
                        smoothMonotone: "x",
                        symbol: "none",
                        data: seriesData.temperature.map((item) => [item.observedAt, item.value]),
                        yAxisIndex: 0,
                    },
                ],
            };


            setMintakaChart(option);
        } catch (err) {
            console.error(err);
        } finally {
            setIsLoading(false);
        }
    }

    useEffect(() => {
        if (!selectedDate) return;
        runMintaka();
    }, [selectedDate])


    useEffect(() => {
        if (!selectedSensor) return;
        Axios.get(`/api/Fiware/GetAllDataByType?entityType=${selectedSensor.type}`)
            .then((response) => {
                if (!response) return;
                const data = response.data.data[0];
                const { type } = data;
                const mergedData = Object.keys(data)
                    .filter((key) => fields[selectedSensor.type].includes(key))
                    .map((key) => ({ name: key, value: data[key] }));

                GetAlarmDetailById(getAlarmId(type)).then(res => {
                    setChartData({
                        values: mergedData,
                        alarmRequirements: res?.alarmRequirements || [],
                        updatedAt: data.updatedAt || ""
                    });
                });
            })
            .catch((error) => {
                console.error("Error fetching sensor data:", error);
            });
        if (selectedSensor.type == "ToprakNemSensoru") runMintaka();
        createPoi(selectedSensor);
    }, [selectedSensor]);

    const getAlarmId = (deviceName) => {
        return alarmIds[deviceName];
    }

    const fieldNameMappings = {
        RuzgarSensoru: {
            modbus_chn_1: "Anlık Hız (m/s)",
            modbus_chn_2: "Rüzgar Yönü (0-360°)",
            modbus_chn_3: "Maksimum Hız (m/s)",
            modbus_chn_4: "Rüzgar Seviyesi (1-17)",
        },
        CO2Sensor: {
            modbus_chn_3: "CO (ppm)",
        },
        HavaSensoru: {
            co2: "CO (ppm)",
            pm2_5: "PM2.5",
            pm10: "PM10",
            tvoc: "TVOC",
            humidity: "Nem (%)",
            temperature: "Sıcaklık (°C)",
            pressure: "Basınç (hPa)",
        },
        ToprakNemSensoru: {
            ec: "Elektriksel İletkenlik (µs/cm)",
            moisture: "Toprak Nemi (%)",
            temperature: "Sıcaklık (°C)",
        },
    };

    const getTurkishName = (fieldName, sensorType) => {
        return fieldNameMappings[sensorType]?.[fieldName] || fieldName;
    };

    const wrapText = (text, maxLen = 12) => {
        if (!text) return '';
        const str = String(text);
        if (str.length <= maxLen) return str;
        const words = str.split(' ');
        const lines = [];
        let current = '';
        for (const word of words) {
            const next = current ? `${current} ${word}` : word;
            if (next.length <= maxLen) {
                current = next;
            } else {
                if (current) lines.push(current);
                current = word;
            }
        }
        if (current) lines.push(current);
        return lines.join('\n');
    };

    const runScenario = async () => {
        fetchSensorData().then((data) => {
            setSensorDatas(data.data);
        }).catch((error) => {
            console.error("Error fetching sensor data:", error);
        });
    }

    const createPoi = (selectedSensor) => {
        if (!selectedSensor) return;
        const { geometry } = selectedSensor;
        const { coordinates } = geometry;

        let marker;
        let iconUrl = "";
        switch (selectedSensor.type) {
            case "CO2Sensor":
                marker = "WEATHER_STATION_SENSOR";
                iconUrl = `${DocmanAxios.getUri()}/api/Document/259f21de-9324-42e3-be2b-3880020df323`
                break;
            case "ToprakNemSensoru":
                marker = "WATER";
                iconUrl = `${DocmanAxios.getUri()}/api/Document/d7780ca9-bf0a-4932-b1b9-c9c8382e7c5a`
                break;
            case "HavaSensoru":
                marker = "AIR_POLLUTION";
                iconUrl = `${DocmanAxios.getUri()}/api/Document/050a0e84-3c85-457f-8226-afc1641d52b7`
                break;
            case "RuzgarSensoru":
                marker = "WEATHER_STATION_SENSOR";
                iconUrl = `${DocmanAxios.getUri()}/api/Document/259f21de-9324-42e3-be2b-3880020df323`
                break;
            default:
                marker = "DEFAULT";
                break;
        }

        const poi = {
            id: `cevre_sensor_${selectedSensor.id}`,
            type: "poi",
            coord: `${coordinates[1]},${coordinates[0]}`,
            coord_z: 5,
            scale: 15,
            color: "#FF5733",
            marker: {
                name: marker,
                iconUrl
            },
        };

        window.MapInstance.createScenario("AddPOI", poi, () => {
            window.MapInstance.createScenario("FocusScenarioObject", {
                id: [poi.id],
                object_type: "poi"
            })
        });
    }

    const handleSensorSelect = (value) => {
        if (!value || value === selectedSensor?.type) return;
        if (selectedSensor) handleRemove();
        const sensor = SENSOR_OPTIONS.find((option) => option.value === value);
        setChartData(null);

        const found = sensorDatas?.find((sensorData) => sensorData.type === value);
        if (found) {
            setSelectedSensor({
                ...found,
                displayName: sensor.name,
            })
        }
    };

    const fetchSensorData = async () => {
        const res = await Axios.get('/api/Fiware/GetAllDataByType?entityType=cevresensorlerikonum');
        return res.data;
    }

    const handleRemove = () => {
        window.MapInstance.createScenario("RemoveScenarioObject", {
            id: [`cevre_sensor_${selectedSensor?.id}`],
            object_type: "poi"
        }, false);
    };

    const handleRun = () => {
        runScenario();
    };

    const createOption = ({ item }) => {
        const { name, value } = item;
        let numericValue = Number(value) || 0;

        // Rüzgar sensörü: modbus_chn_1 ve modbus_chn_3 değerlerini 100'e böl
        if (selectedSensor?.type === "RuzgarSensoru" && (name === "modbus_chn_1" || name === "modbus_chn_3")) {
            numericValue = numericValue / 100;
        }
        // Sensöre özel range
        const range = gaugeRanges[selectedSensor?.type]?.[name] || { min: 0, max: Math.max(numericValue * 1.2, 1) };

        return {
            series: [
                {
                    type: 'gauge',
                    startAngle: 180,
                    endAngle: 0,
                    center: ['50%', '50%'],
                    radius: '90%',
                    min: range.min,
                    max: range.max,
                    splitLine: { show: false },
                    axisLabel: { show: false },
                    axisLine: {
                        lineStyle: {
                            width: 6,
                            color: [[1, '#2196F3']]
                        }
                    },
                    pointer: {
                        icon: 'path://M12.8,0.7l12,40.1H0.7L12.8,0.7z',
                        length: '12%',
                        width: 20,
                        offsetCenter: [0, '-70%'],
                        itemStyle: { color: '#FFF' }
                    },
                    detail: {
                        fontSize: 24,
                        offsetCenter: [0, '-35%'],
                        valueAnimation: true,
                        formatter: (v) => {
                            // Sayıyı iki basamaklı string olarak formatla
                            const fixed = v.toFixed(2);
                            // Tam sayı mı kontrol et
                            if (Number(fixed) % 1 === 0) {
                                // Tam sayıysa sadece binlik ayırıcı ile yaz
                                return Number(fixed).toLocaleString('tr-TR');
                            } else {
                                // Ondalık varsa virgülle ayır
                                const parts = fixed.split('.');
                                parts[0] = Number(parts[0]).toLocaleString('tr-TR');
                                return parts.join(',');
                            }
                        },
                        color: '#fff'
                    },
                    title: {
                        show: true,
                        fontSize: 14,
                        color: '#fff',
                        offsetCenter: [0, '12%']
                    },
                    data: [{ value: numericValue, name: wrapText(getTurkishName(name, selectedSensor?.type), 12) }]
                }
            ]
        };
    };

    const chartRef = useRef(null);

    const { Left, Right } = usePortal(activeScenarioId?.id);

    return (
        <>
            <Left>
                <Wrapper>
                    <SelectDT
                        name="Sensör Seçiniz"
                        data={SENSOR_OPTIONS}
                        onChange={handleSensorSelect}
                        value={selectedSensor?.type || ""}
                        placeholder="Seçiniz"
                    />
                </Wrapper>
            </Left>
            {
                selectedSensor && (
                    <Right>
                        <Wrapper>
                            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                                <div ref={chartRef} style={{ paddingTop: "1rem", height: "100%", maxWidth: "24rem", minWidth: "20rem", width: "100%", borderRadius: "10px" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 1rem", backgroundColor: "rgba(0, 0, 0, 0.5)", color: "white", textAlign: "center", borderRadius: "8px", padding: "0.2rem" }}>
                                        <div style={{ width: "100%" }}>
                                            {selectedSensor.displayName}
                                        </div>
                                        <ExportButton
                                            targetRef={chartRef}
                                            componentName={selectedSensor?.displayName || "Sensör Verisi"}
                                            data={chartData?.values?.map(item => ({
                                                "Parametre": getTurkishName(item.name, selectedSensor?.type),
                                                "Değer": item?.value?.value ?? item?.value ?? "-",
                                            })) || []}
                                        />
                                    </div>
                                    {
                                        chartData?.updatedAt && (
                                            <p style={{ fontSize: "0.8rem", color: "white", textAlign: "center" }}>
                                                Son Güncelleme Zamanı:<br />
                                                {chartData?.updatedAt}
                                            </p>
                                        )
                                    }
                                    <div style={{ display: "grid", gridTemplateColumns: chartData !== null ? "repeat(2, 1fr)" : "1fr", gridGap: "1rem", height: "calc(100% - 2rem)", padding: "1rem" }}>
                                        {
                                            chartData !== null ? (
                                                chartData?.values
                                                    ?.slice()
                                                    .sort((a, b) => a.name.localeCompare(b.name))
                                                    .map((item) => (
                                                        <div key={`${item.value}-${item.name}`} style={{ height: "100%" }}>
                                                            <EChartsReact
                                                                style={{ width: "160px", height: "160px" }}
                                                                option={createOption({ item, alarmRequirements: chartData?.alarmRequirements })}
                                                            />
                                                        </div>
                                                    ))
                                            ) : (
                                                <div style={{ display: "flex", justifyContent: "center" }}>
                                                    <LoadingBox />
                                                </div>
                                            )
                                        }
                                    </div>
                                </div>
                            </div>
                        </Wrapper>
                    </Right>
                )
            }

            {
                selectedSensor && selectedSensor.type == "ToprakNemSensoru" && (
                    <Right>
                        <Wrapper>
                            <div style={{ height: "fit-content", maxWidth: "24rem", width: "100%", padding: "1rem" }}>
                                <Input
                                    type="date"
                                    value={selectedDate}
                                    onChange={(e) => setSelectedDate(e.target.value)}
                                    style={{ marginBottom: "1rem", width: "fit-content", height: "fit-content" }}
                                    className="date-input"
                                />
                                {isLoading || !mintakaChart ? (
                                    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: 300 }}>
                                        <LoadingBox />
                                    </div>
                                ) : (
                                    <EChartsReact option={mintakaChart} style={{ height: 300 }} />
                                )}
                            </div>
                        </Wrapper>
                    </Right>
                )
            }


            <button
                id={`run-scenario-button-${activeScenarioId.id}`}
                onClick={handleRun}
                className="hidden absolute top-[300px] right-1 -translate-y-12 bg-red-500"
            >
                Senaryo Başlat
            </button>
            <button
                id={`remove-scenario-button-${activeScenarioId.id}`}
                onClick={handleRemove}
                className="hidden absolute top-[350px] right-1 -translate-y-12 bg-lime-500"
            >
                Senaryo Durdur
            </button>
        </>
    );
}

