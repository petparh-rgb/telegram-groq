export const businessMarket = Object.freeze({
  "model-agency": Object.freeze({
    id:"model-agency",name:"Модельное агентство «Линия»",kind:"business_purchase",price:18_000_000,
    locationId:"modelagency",details:"Готовое агентство: команда, офис и действующая студия.",
  }),
  "sofia-foundation": Object.freeze({
    id:"sofia-foundation",name:"Благотворительный фонд «Открытые двери»",kind:"foundation_endowment",
    price:5_000_000,details:"Стартовый бюджет фонда. Отдельное здание не требуется.",
  }),
});
export const cityBusinessListing = id => Object.hasOwn(businessMarket,id) ? businessMarket[id] : null;
