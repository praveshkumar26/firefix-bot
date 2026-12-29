#include <Arduino.h>

// D3 controls the external fan driver, and the two enable pins control motor speed.
constexpr byte LEFT_IR = A0, CENTER_IR = A1, RIGHT_IR = A2;
constexpr byte FAN = 3, TRIG = 11, ECHO = 12;
constexpr byte LEFT_EN = 5, LEFT_IN1 = 7, LEFT_IN2 = 8;
constexpr byte RIGHT_EN = 6, RIGHT_IN1 = 9, RIGHT_IN2 = 10;

constexpr bool FLAME_RAISES_READING = true;
constexpr int DETECT = 500, CLEAR_READING = 0;
constexpr int STOP_CM = 18, OBSTACLE_CM = 24, SLOW_CM = 32;
constexpr int DRIVE_PWM = 85, SLOW_PWM = 72, TURN_PWM = 90;
constexpr unsigned long CLEAR_MS = 250, FAN_LIMIT_MS = 8000;
constexpr unsigned long POST_FLAME_PAUSE_MS = 2400;
constexpr unsigned long PING_INTERVAL_MS = 65;
constexpr unsigned long ECHO_TIMEOUT_US = 24000, MISSING_ECHO_MS = 650;
constexpr unsigned long BACK_AWAY_MS = 300, TURN_AWAY_MS = 950;
constexpr unsigned long HALF_SWEEP_MS = 1010;
constexpr unsigned long ECHO_US_PER_CM = 58;

struct Move {
  int left, right;
  unsigned long duration;
};

Move search[] = {
  {DRIVE_PWM, DRIVE_PWM, 850},    // Move forward.
  {-TURN_PWM, TURN_PWM, HALF_SWEEP_MS},  // First sweep, about half a turn.
  {TURN_PWM, -TURN_PWM, 505},     // Second sweep, varied on each cycle.
  {-SLOW_PWM, -SLOW_PWM, 220}    // Optional short backup.
};
byte searchSteps = 3;

void chooseSearchPattern() {
  const int firstTurn = random(2) == 0 ? -TURN_PWM : TURN_PWM;
  // Usually sweep back. Sometimes keep turning to change the next heading.
  const int secondTurn = random(4) == 0 ? firstTurn : -firstTurn;
  search[0].duration = random(700, 1701);
  search[1] = {firstTurn, -firstTurn, HALF_SWEEP_MS};
  search[2] = {secondTurn, -secondTurn, static_cast<unsigned long>(random(250, 851))};
  searchSteps = random(4) == 0 ? 4 : 3;
}

const __FlashStringHelper *searchLabel(byte phase) {
  if (phase == 1) return F("Scanning 180 degrees");
  if (phase == 2) return F("Scanning a different direction");
  if (phase == 3) return F("Backing up to vary the search");
  return F("Roaming and scanning");
}

enum class State { Roam, Turn, Approach, Fan, PauseAfterFlame, Reverse, TurnAway };
void enter(State next, unsigned long now, const __FlashStringHelper *label);
State state = State::Roam;
byte step = 0;
unsigned long entered = 0, lastPing = 0, lastValidEcho = 0, lastFlame = 0;
int leftCommand = 0, rightCommand = 0;
bool closeEchoSeen = false;

void wheel(byte enable, byte first, byte second, int pwm, int &previous) {
  if (pwm == previous) return;
  analogWrite(enable, 0);
  digitalWrite(first, pwm > 0);
  digitalWrite(second, pwm < 0);
  analogWrite(enable, abs(pwm));
  previous = pwm;
}

void drive(int left, int right) {
  wheel(LEFT_EN, LEFT_IN1, LEFT_IN2, left, leftCommand);
  wheel(RIGHT_EN, RIGHT_IN1, RIGHT_IN2, right, rightCommand);
}

void enter(State next, unsigned long now, const __FlashStringHelper *label) {
  drive(0, 0);
  state = next;
  entered = now;
  closeEchoSeen = false;
  Serial.print(F("MODE "));
  Serial.println(label);
}

int readIr(byte pin) {
  const int value = analogRead(pin);
  return FLAME_RAISES_READING ? value : 1023 - value;
}

unsigned long ping(unsigned long now) {
  lastPing = now;
  digitalWrite(TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  // A zero echo means the ultrasonic sensor did not get a reading.
  return pulseInLong(ECHO, HIGH, ECHO_TIMEOUT_US);
}

void resumeSearch(unsigned long now) {
  step = 0;
  chooseSearchPattern();
  enter(State::Roam, now, F("Roaming and scanning"));
}

void setup() {
  const byte outputs[] = {
    FAN, TRIG, LEFT_EN, LEFT_IN1, LEFT_IN2, RIGHT_EN, RIGHT_IN1, RIGHT_IN2
  };
  for (byte pin : outputs) {
    digitalWrite(pin, LOW);
    pinMode(pin, OUTPUT);
  }
  pinMode(ECHO, INPUT);
  Serial.begin(115200);
  randomSeed(1UL + (static_cast<unsigned long>(analogRead(A3)) << 10) + micros());
  lastPing = millis() - PING_INTERVAL_MS;
  resumeSearch(millis());
}

void loop() {
  const unsigned long now = millis();
  const unsigned long elapsed = now - entered;
  const int left = readIr(LEFT_IR);
  const int center = readIr(CENTER_IR);
  const int right = readIr(RIGHT_IR);
  const bool ahead = center >= DETECT;
  const bool side = left >= DETECT || right >= DETECT;

  switch (state) {
    case State::Roam:
      if (step != 0 && (ahead || side)) {
        enter(State::Turn, now, F("Turning toward flame"));
      } else if (elapsed >= search[step].duration) {
        step = (step + 1) % searchSteps;
        if (step == 0) chooseSearchPattern();
        enter(State::Roam, now, searchLabel(step));
      } else if (step != 0) {
        drive(search[step].left, search[step].right);
      } else if (now - lastPing >= PING_INTERVAL_MS) {
        const unsigned long echo = ping(now);
        if (!ahead && echo != 0 && echo <= OBSTACLE_CM * ECHO_US_PER_CM) {
          enter(State::Reverse, millis(), F("Backing away from obstacle"));
        } else if (ahead || side) {
          enter(State::Turn, millis(), F("Turning toward flame"));
        } else if (echo != 0) {
          drive(search[step].left, search[step].right);
        } else {
          drive(0, 0);
        }
      } else if (ahead || side) {
        drive(0, 0);
      }
      break;

    case State::Turn:
      if (ahead) {
        lastValidEcho = now;
        enter(State::Approach, now, F("Approaching flame"));
      } else if (side) {
        const bool turnLeft = left >= right;
        drive(turnLeft ? -TURN_PWM : TURN_PWM, turnLeft ? TURN_PWM : -TURN_PWM);
      } else {
        resumeSearch(now);
      }
      break;

    case State::Approach:
      if (!ahead) {
        if (closeEchoSeen) enter(State::Reverse, now, F("Backing away from obstacle"));
        else enter(State::Turn, now, F("Lining up with flame"));
      } else if (now - lastPing >= PING_INTERVAL_MS) {
        const unsigned long echo = ping(now);
        const unsigned long measuredAt = millis();
        if (echo == 0) {
          drive(0, 0);
          closeEchoSeen = false;
          if (measuredAt - lastValidEcho >= MISSING_ECHO_MS) resumeSearch(measuredAt);
        } else if (echo <= STOP_CM * ECHO_US_PER_CM) {
          // Brake on the first close echo. Confirm the reading before running the fan.
          drive(0, 0);
          if (readIr(CENTER_IR) < DETECT) {
            enter(State::Reverse, measuredAt, F("Backing away from obstacle"));
          } else if (closeEchoSeen) {
            enter(State::Fan, measuredAt, F("Extinguishing"));
            lastFlame = measuredAt;
            digitalWrite(FAN, HIGH);
          } else {
            closeEchoSeen = true;
          }
        } else {
          lastValidEcho = measuredAt;
          closeEchoSeen = false;
          const int speed = echo <= SLOW_CM * ECHO_US_PER_CM ? SLOW_PWM : DRIVE_PWM;
          drive(speed, speed);
        }
      }
      break;

    case State::Fan:
      if (center > CLEAR_READING) lastFlame = now;
      if (now - lastFlame >= CLEAR_MS) {
        digitalWrite(FAN, LOW);
        enter(State::PauseAfterFlame, now, F("Pausing after flame clears"));
      } else if (elapsed >= FAN_LIMIT_MS) {
        digitalWrite(FAN, LOW);
        enter(State::Reverse, now, F("Backing away after fan timeout"));
      }
      break;

    case State::PauseAfterFlame:
      if (elapsed >= POST_FLAME_PAUSE_MS) {
        // Start with a turn while the extinguished candle is still ahead.
        chooseSearchPattern();
        step = 1;
        enter(State::Roam, now, searchLabel(step));
      }
      break;

    case State::Reverse:
      if (elapsed < BACK_AWAY_MS) drive(-DRIVE_PWM, -DRIVE_PWM);
      else enter(State::TurnAway, now, F("Turning to rescan"));
      break;

    case State::TurnAway:
      if (elapsed < TURN_AWAY_MS) drive(-TURN_PWM, TURN_PWM);
      else resumeSearch(now);
      break;
  }
}
