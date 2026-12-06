// Proposed first-wave profiles. Asset keys are not URLs. No DB writes.
export const FIRST_WAVE = Object.freeze([
  {
    "key": "mark",
    "name": "Марк",
    "age": 35,
    "profession": "Владелец ночного клуба",
    "goal": "Развить заведение",
    "assetKey": "mark.jpg",
    "schedule": {
      "days": [
        5,
        6,
        0
      ],
      "start": 22,
      "end": 5,
      "locationId": "nightclub",
      "activity": "Рабочие дела"
    }
  },
  {
    "key": "karina",
    "name": "Карина",
    "age": 26,
    "profession": "Бармен",
    "goal": "Создать авторское меню",
    "assetKey": "karina.jpg",
    "schedule": {
      "days": [
        3,
        4,
        5,
        6,
        0
      ],
      "start": 22,
      "end": 6,
      "locationId": "clubbar",
      "activity": "Рабочие дела"
    }
  },
  {
    "key": "denis",
    "name": "Денис",
    "age": 29,
    "profession": "Охранник",
    "goal": "Стабильная работа",
    "assetKey": "denis.jpg",
    "schedule": {
      "days": [
        3,
        4,
        5,
        6,
        0
      ],
      "start": 22,
      "end": 6,
      "locationId": "nightclub",
      "activity": "Рабочие дела"
    }
  },
  {
    "key": "kristina",
    "name": "Кристина",
    "age": 25,
    "profession": "Администратор фитнес-клуба",
    "goal": "Получить повышение",
    "assetKey": "kristina.jpg",
    "schedule": {
      "days": [
        1,
        2,
        3,
        4,
        5
      ],
      "start": 9,
      "end": 17,
      "locationId": "reception",
      "activity": "Рабочие дела"
    }
  },
  {
    "key": "andrey",
    "name": "Андрей",
    "age": 31,
    "profession": "Фитнес-тренер",
    "goal": "Подготовить спортивный проект",
    "assetKey": "andrey.jpg",
    "schedule": {
      "days": [
        1,
        2,
        3,
        4,
        5,
        6
      ],
      "start": 10,
      "end": 19,
      "locationId": "gymweights",
      "activity": "Рабочие дела"
    }
  },
  {
    "key": "eva",
    "name": "Ева",
    "age": 24,
    "profession": "Бариста",
    "goal": "Открыть свою кофейню",
    "assetKey": "eva.jpg",
    "schedule": {
      "days": [
        1,
        2,
        3,
        4,
        5
      ],
      "start": 8,
      "end": 16,
      "locationId": "cafecounter",
      "activity": "Рабочие дела"
    }
  },
  {
    "key": "mikhail",
    "name": "Михаил",
    "age": 38,
    "profession": "Владелец ресторана",
    "goal": "Развить ресторан",
    "assetKey": "mikhail.jpg",
    "schedule": {
      "days": [
        2,
        3,
        4,
        5,
        6
      ],
      "start": 12,
      "end": 21,
      "locationId": "restaurant",
      "activity": "Рабочие дела"
    }
  },
  {
    "key": "diana",
    "name": "Диана",
    "age": 28,
    "profession": "Стилист",
    "goal": "Собрать клиентскую базу",
    "assetKey": "diana.jpg",
    "schedule": {
      "days": [
        1,
        2,
        3,
        4,
        5
      ],
      "start": 10,
      "end": 19,
      "locationId": "mallshops",
      "activity": "Рабочие дела"
    }
  },
  {
    "key": "oleg",
    "name": "Олег",
    "age": 36,
    "profession": "Сосед Макса",
    "goal": "Обустроить дом",
    "assetKey": "oleg.jpg",
    "schedule": {
      "days": [
        1,
        2,
        3,
        4,
        5
      ],
      "start": 18,
      "end": 21,
      "locationId": "residential",
      "activity": "Свободное время"
    }
  },
  {
    "key": "marina",
    "name": "Марина",
    "age": 33,
    "profession": "Соседка Макса",
    "goal": "Организовать районные мероприятия",
    "assetKey": "marina.jpg",
    "schedule": {
      "days": [
        1,
        2,
        3,
        4,
        5
      ],
      "start": 17,
      "end": 20,
      "locationId": "residential",
      "activity": "Свободное время"
    }
  },
  {
    "key": "erik",
    "name": "Эрик",
    "age": 30,
    "profession": "Фотограф",
    "goal": "Провести выставку",
    "assetKey": "erik.jpg",
    "schedule": {
      "days": [
        1,
        2,
        3,
        4,
        5
      ],
      "start": 11,
      "end": 18,
      "locationId": "center",
      "activity": "Рабочие дела"
    }
  },
  {
    "key": "milana",
    "name": "Милана",
    "age": 27,
    "profession": "Модель",
    "goal": "Получить профессиональный контракт",
    "assetKey": "milana.jpg",
    "schedule": {
      "days": [
        1,
        2,
        3,
        4,
        5
      ],
      "start": 10,
      "end": 17,
      "locationId": "center",
      "activity": "Рабочие дела"
    }
  }
].map(profile=>Object.freeze({...profile,schedule:Object.freeze({...profile.schedule,days:Object.freeze(profile.schedule.days)})})));
