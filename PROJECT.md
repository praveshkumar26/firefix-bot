# Arduino Fire-Extinguishing Robot

I built a small Arduino Uno robot that finds candle flames and blows them out with a fan. The chassis has two driven wheels and a front caster. Three infrared sensors guide the robot toward a flame, and an ultrasonic sensor measures the distance ahead.

- [Arduino sketch](firmware/SimpleFireRobot/SimpleFireRobot.ino)
- [3D browser simulation](Fire%20Robot%20Simulation.html)
- [Build and contribution instructions](README.md)

## How it works

1. **Search.** The robot drives forward and scans about half a turn. It varies the forward distance, sweep direction, and second turn angle. On some search cycles it backs up briefly before starting again.
2. **Turn and approach.** A side IR reading tells the robot which way to turn. Once the middle sensor detects the flame, both motors drive forward at the same speed. The robot slows within 32 cm and stops at 18 cm.
3. **Put out the flame.** The first close ultrasonic reading stops the wheels. A second close reading and a center flame signal start the fan. The fan switches off once the center reading stays at zero for 250 ms. An eight-second limit ends the attempt if the signal persists.
4. **Resume searching.** After the flame goes out, the robot holds still for about 2.4 seconds, then turns to look for another flame.
5. **Avoid obstacles.** While roaming, a close object ahead without a center flame signal makes the robot stop, reverse briefly, and turn away. The ultrasonic sensor faces forward, so reverse travel has no rear distance measurement.

```mermaid
flowchart TD
    Search([Roam and scan]) --> Sensor{What is ahead?}
    Sensor -->|Flame| Aim[Turn toward the flame and approach]
    Sensor -->|Close obstacle| Avoid[Stop, back up, and turn away]
    Sensor -->|Neither| Search
    Avoid --> Search
    Aim --> Fan[Stop at the set distance and run the fan]
    Fan -->|Flame clears| Pause[Pause with the fan off]
    Fan -->|Fan timeout| Avoid
    Pause --> Search
```

## Hardware

| Component | Quantity |
| --- | --- |
| Arduino Uno | 1 |
| N20 geared motors and drive wheels | 2 each |
| Front caster | 1 |
| L298 motor driver | 1 |
| Analog IR flame sensors | 3 |
| Trigger/echo ultrasonic sensor | 1 |
| Top-mounted fan with an external driver | 1 |
| 12 V battery and buck converter | 1 each |

## Arduino signal wiring

| Signal | Arduino Uno pin |
| --- | --- |
| Left, center, and right IR analog outputs | A0, A1, A2 |
| L298 left channel enable and direction | D5, D7, D8 |
| L298 right channel enable and direction | D6, D9, D10 |
| Ultrasonic trigger and echo | D11, D12 |
| External fan driver control | D3 |

## Run the project

Open the sketch in the Arduino IDE and select **Arduino Uno**. The IR polarity, thresholds, distances, and timing are grouped near the top of the sketch. Check them against the actual modules and wheel speeds during a bench test.

In the browser simulation, choose **No candles** to watch the search pattern or **Six candles** to try the extinguishing cycle. The model uses equal wheel commands for straight travel. The physical robot in the test video drifted because of wheel alignment.
