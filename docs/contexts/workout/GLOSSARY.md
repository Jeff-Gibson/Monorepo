# Workout

Autoregulated hypertrophy training domain: planning multi-week training blocks, logging sets in the gym, capturing recovery and stimulus biofeedback, and adapting weekly volume and load prescriptions.

## Language

### Program Structure

**Mesocycle**:
A planned multi-week hypertrophy training block (typically 4 to 8 **Microcycles**) concluding with a **Deload**, materialized as a grid of **Microcycles** and scheduled **Workouts**.
_Avoid_: Program, block, routine, plan

**Microcycle**:
A single training week within a **Mesocycle**, carrying a week-level target **RIR** (or **Deload** designation) and a fixed sequence of scheduled **Workouts**. In code and docs say **Microcycle**; in user-facing copy say "week(s)".
_Avoid_: Training week, cycle week

**Deload**:
The final **Microcycle** of a **Mesocycle**, designed to dissipate accumulated fatigue by reducing working set volume and increasing target **RIR**.
_Avoid_: Rest week, recovery week, off week

**Workout**:
A single scheduled training day inside a **Microcycle** containing an ordered list of **Exercise Slots** and progressing through `Planned`, `InProgress`, and `Completed` states.
_Avoid_: Workout session, training day, day template

**Exercise Slot**:
A position within a **Workout** targeting a specific **Muscle Group** and assigned a concrete **Exercise**, holding an ordered list of **Set Rows** for that week. While building a **Mesocycle**, the user can remove any slot by choice—leaving it out of the plan or replacing its **Exercise** with a different one.
_Avoid_: Exercise entry, workout item

**Set Row**:
A single working set inside an **Exercise Slot** that pairs its target **Prescription** with the user's logged actual weight, reps, and completion state.
_Avoid_: Set log, set entry

**Prescription**:
The target parameters recommended for a **Set Row**—always including target **RIR**, and including target load and target reps once seeded by prior performance (unseeded exercises in Week 1 prescribe only target **RIR**).
_Avoid_: Target, goal, recommendation

### Exercise & Muscle Taxonomy

**Exercise**:
A distinct resistance training movement in the catalog defined by its name, **Primary Muscle Group**, optional **Secondary Muscle Groups**, **Equipment Type**, and minimum load increment (with no associated rep range tier).
_Avoid_: Movement, lift

**Muscle Group**:
One of the canonical anatomical muscle divisions tracked for **Volume Landmarks**, **Muscle Priority**, and **Soreness**.
_Avoid_: Body part, muscle

**Primary Muscle Group**:
The main **Muscle Group** trained by an **Exercise**; each completed working set counts `1:1` (direct sets only) toward this muscle group's weekly volume and **Volume Landmarks**.
_Avoid_: Target muscle, main muscle

**Secondary Muscle Group**:
An ancillary **Muscle Group** involved in a compound **Exercise**, recorded as informational metadata without contributing fractional sets toward **Volume Landmarks**.
_Avoid_: Synergist, helper muscle

**Equipment Type**:
The category of apparatus required to perform an **Exercise** (`Barbell`, `Dumbbell`, `Machine`, `Cable`, `Bodyweight`), filtered against the user's **Equipment Profile**.
_Avoid_: Gear, implement, modality

**Equipment Profile**:
The user's configured set of available **Equipment Types**, used to filter the **Exercise** catalog and auto-fill **Exercise Slots**.
_Avoid_: Gym profile, available gear

### Hypertrophy & Autoregulation

**RIR** (Reps in Reserve):
The estimated number of additional repetitions a user could have performed before reaching momentary muscular failure at the end of a set.
_Avoid_: RPE, intensity score

**Muscle Priority**:
The growth emphasis assigned to a **Muscle Group** for a **Mesocycle** (`Emphasize`, `Grow`, or `Maintain`), governing its starting set volume and how aggressively volume scales across **Microcycles**.
_Avoid_: Focus level, muscle tier, track

**Recovery Budget**:
A cap on the systemic recovery cost of a **Mesocycle**'s combined **Muscle Priorities**, preventing the user from emphasizing more **Muscle Groups** simultaneously than they can recover from.
_Avoid_: Fatigue cap, priority points

**Volume Landmarks**:
The four weekly direct-set reference thresholds for a **Muscle Group**, used to seed Week 1 starting volume and render analytics reference zones (while actual upper volume progression is governed by the user's **Biofeedback** rather than hard-clamped at static **MRV**):

- **MV** (Maintenance Volume): minimum weekly sets to preserve existing muscle mass (Week 1 baseline for `Maintain` priority).
- **MEV** (Minimum Effective Volume): minimum weekly sets required to stimulate new hypertrophy (Week 1 baseline for `Grow` and `Emphasize` priorities).
- **MAV** (Maximum Adaptive Volume): the weekly set reference zone typically producing optimal hypertrophy gains.
- **MRV** (Maximum Recoverable Volume): the reference threshold above which fatigue typically exceeds recovery capacity.

**Biofeedback**:
Subjective recovery and stimulus ratings captured around training that drive weekly set volume autoregulation:

- **Soreness**: pre-exercise rating (`1–4`) of how a **Muscle Group** recovered since its previous session.
- **Joint Pain**: post-exercise rating (`0–2`) of articular discomfort experienced during an **Exercise**.
- **Pump**: post-exercise rating (`1–3`) of local cell swelling and blood flow in the **Primary Muscle Group**.
- **Workload**: post-exercise rating (`1–4`) of perceived muscular disruption and effort for an **Exercise**.
